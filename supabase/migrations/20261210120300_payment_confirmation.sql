-- Fix 3: payments are confirmed by the administrator.
--
-- The shop has no payment provider (out of scope for this project), so checkout can't
-- know whether the GCash transfer arrived. The customer now enters the GCash reference
-- number, and the admin marks the order as paid after checking it in the GCash app.
--
-- orders.payment_status:
--   unpaid      new orders; the customer sees "Awaiting payment confirmation"
--   paid        the admin confirmed the payment (paid_at is set)
--   refund_due  a paid order was cancelled; the money has to go back
--   refunded    the admin sent the money back
--
-- Rules (enforced by triggers, so they hold for the admin screen and for SQL):
--   * unpaid -> paid, and back to unpaid (undo), only while the order is pending
--   * an order must be paid before it can be shipped
--   * cancelling a paid order sets refund_due; refund_due -> refunded only when cancelled

-- ---------- columns ----------

alter table public.orders
  add column if not exists payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'paid', 'refund_due', 'refunded')),
  add column if not exists paid_at timestamptz,
  -- null for orders placed before this migration.
  add column if not exists payment_reference text
    check (payment_reference ~ '^[0-9]{8,20}$');

-- Orders that were already shipped or delivered count as paid (paid_at stays empty:
-- the date is unknown). Pending and cancelled orders stay unpaid.
-- This UPDATE doesn't touch the status column, so the status triggers don't run.
update public.orders
  set payment_status = 'paid'
  where status in ('shipped', 'delivered') and payment_status = 'unpaid';

-- ---------- status rules: paid before shipped, refund on cancel ----------

create or replace function public.orders_check_status() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if old.status = 'cancelled' then
    raise exception 'Order % is cancelled and its status can no longer change.', old.order_number
      using errcode = 'JB409';
  end if;
  if old.status = 'delivered' and new.status = 'cancelled' then
    raise exception 'Delivered orders cannot be cancelled.' using errcode = 'JB409';
  end if;
  if not (
    (old.status = 'pending' and new.status in ('shipped', 'cancelled'))
    or (old.status = 'shipped' and new.status in ('delivered', 'cancelled'))
  ) then
    raise exception 'An order can''t go from % to %.', old.status, new.status using errcode = 'JB409';
  end if;
  if new.status = 'shipped' and new.payment_status <> 'paid' then
    raise exception 'Mark the payment as received before shipping order %.', old.order_number
      using errcode = 'JB409';
  end if;
  if new.status = 'cancelled' and new.payment_status = 'paid' then
    new.payment_status := 'refund_due';
  end if;
  new.status_updated_at := now();
  return new;
end;
$$;

-- ---------- payment rules ----------

create or replace function public.orders_check_payment() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.payment_status is not distinct from old.payment_status then
    return new;
  end if;
  if old.payment_status = 'unpaid' and new.payment_status = 'paid' and new.status = 'pending' then
    new.paid_at := now();
  elsif old.payment_status = 'paid' and new.payment_status = 'unpaid' and new.status = 'pending' then
    new.paid_at := null;
  elsif old.payment_status = 'refund_due' and new.payment_status = 'refunded' and new.status = 'cancelled' then
    null;
  elsif old.payment_status = 'paid' and new.payment_status = 'refund_due' and new.status = 'cancelled' then
    null;
  else
    raise exception 'Payment can''t go from % to % while the order is %.',
      old.payment_status, new.payment_status, new.status
      using errcode = 'JB409';
  end if;
  return new;
end;
$$;

drop trigger if exists orders_check_payment on public.orders;
create trigger orders_check_payment
  before update of payment_status on public.orders
  for each row execute function public.orders_check_payment();

-- ---------- function the API route calls ----------

-- p_payment_status: 'paid' (Mark as paid), 'unpaid' (Undo), or 'refunded' (Mark refunded).
create or replace function public.admin_set_payment_status(p_order_id bigint, p_payment_status text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_payment_status is null or p_payment_status not in ('paid', 'unpaid', 'refunded') then
    raise exception 'Payment status must be paid, unpaid or refunded.' using errcode = 'JB400';
  end if;
  perform 1 from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order % does not exist.', p_order_id using errcode = 'JB404';
  end if;
  update public.orders set payment_status = p_payment_status where id = p_order_id;
end;
$$;

revoke execute on function public.admin_set_payment_status(bigint, text) from public, anon, authenticated;
grant execute on function public.admin_set_payment_status(bigint, text) to service_role;

-- ---------- place_order: save the payment reference ----------

-- A new last argument (default null), so the current checkout code keeps working
-- until the new code is deployed. Changing arguments would leave two functions,
-- so the old one is dropped first.
drop function if exists public.place_order(bigint, text, text, text, jsonb, text, numeric, jsonb);

create or replace function public.place_order(
  p_user_id bigint,
  p_email text,
  p_order_number text,
  p_billing_id text,
  p_shipping jsonb,
  p_payment_method text,
  p_shipping_cost numeric,
  p_items jsonb,
  p_payment_reference text default null
) returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_order_id bigint;
  v_line jsonb;
  v_product public.products;
  v_size_row public.product_sizes;
  v_quantity integer;
  v_size text;
  v_unit_price numeric(10, 2);
  v_subtotal numeric(10, 2) := 0;
begin
  insert into public.orders (
    order_number, billing_id, user_id, email, first_name, last_name, address,
    city, province, zip, phone, country, payment_method, payment_reference, shipping_cost, total_amount
  ) values (
    p_order_number, p_billing_id, p_user_id, p_email,
    p_shipping ->> 'firstName', p_shipping ->> 'lastName', p_shipping ->> 'address',
    p_shipping ->> 'city', p_shipping ->> 'province', p_shipping ->> 'zip',
    p_shipping ->> 'phone', coalesce(p_shipping ->> 'country', 'Philippines'),
    p_payment_method, nullif(btrim(p_payment_reference), ''), p_shipping_cost, 0
  )
  returning id into v_order_id;

  for v_line in select * from jsonb_array_elements(p_items) loop
    v_quantity := (v_line ->> 'quantity')::integer;
    v_size := nullif(btrim(v_line ->> 'size'), '');

    -- Lock the row so concurrent orders can't oversell.
    select * into v_product from public.products
      where id = (v_line ->> 'product_id')::bigint
      for update;
    if not found then
      raise exception 'A product in your cart is no longer available.' using errcode = 'JB409';
    end if;

    if exists (select 1 from public.product_sizes where product_id = v_product.id) then
      if v_size is null then
        raise exception 'Please choose a size for %.', v_product.name using errcode = 'JB409';
      end if;
      select * into v_size_row from public.product_sizes
        where product_id = v_product.id and size = v_size
        for update;
      if not found then
        raise exception 'Size % of % is no longer available.', v_size, v_product.name using errcode = 'JB409';
      end if;
      if v_size_row.stock < v_quantity then
        raise exception 'Not enough stock for % in size %.', v_product.name, v_size using errcode = 'JB409';
      end if;
      -- The trigger lowers products.stock to match.
      update public.product_sizes set stock = stock - v_quantity where id = v_size_row.id;
      -- Prices always come from the database, never from the client.
      v_unit_price := coalesce(v_size_row.price, v_product.price);
    else
      if v_product.stock < v_quantity then
        raise exception 'Not enough stock for %.', v_product.name using errcode = 'JB409';
      end if;
      update public.products set stock = stock - v_quantity where id = v_product.id;
      v_unit_price := v_product.price;
      v_size := null;
    end if;

    insert into public.order_items (order_id, product_id, name, image_url, size, quantity, unit_price)
      values (v_order_id, v_product.id, v_product.name, v_product.image_url, v_size, v_quantity, v_unit_price);

    insert into public.stock_movements (product_id, supplier_id, quantity, reason, size)
      values (v_product.id, null, -v_quantity, 'sale', v_size);

    v_subtotal := v_subtotal + v_unit_price * v_quantity;
  end loop;

  update public.orders set total_amount = v_subtotal + p_shipping_cost where id = v_order_id;
  return v_order_id;
end;
$$;

revoke execute on function public.place_order(bigint, text, text, text, jsonb, text, numeric, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.place_order(bigint, text, text, text, jsonb, text, numeric, jsonb, text)
  to service_role;
