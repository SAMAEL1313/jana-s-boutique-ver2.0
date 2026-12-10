-- Fix 4: the admin can change an order's status and restock products from the
-- dashboard instead of the SQL Editor.
--
-- * Status changes follow one path: pending -> shipped -> delivered, and an order
--   can be cancelled while pending or shipped. The rules sit in the orders trigger,
--   so they hold for the admin screen and for SQL alike.
-- * orders.status_updated_at records when the status last changed.
-- * supabase.rpc() can only call functions, not procedures, so cancel_order and
--   restock_product get small function wrappers the API routes call.
--
-- Error codes the API routes read: JB400 bad input, JB404 not found, JB409 not allowed now.

alter table public.orders add column if not exists status_updated_at timestamptz;

-- ---------- status rules: the full list ----------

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
  new.status_updated_at := now();
  return new;
end;
$$;

-- ---------- cancel_order and restock_product: clear error codes ----------

-- Same checks as before, now with error codes so the admin screen can show the message.
create or replace procedure public.cancel_order(p_order_id bigint)
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
begin
  select status into v_status
    from public.orders
    where id = p_order_id
    for update;
  if not found then
    raise exception 'Order % does not exist.', p_order_id using errcode = 'JB404';
  end if;
  if v_status = 'cancelled' then
    raise exception 'This order is already cancelled.' using errcode = 'JB409';
  end if;
  if v_status = 'delivered' then
    raise exception 'Delivered orders cannot be cancelled.' using errcode = 'JB409';
  end if;
  -- The orders triggers check the rule and put the stock back.
  update public.orders set status = 'cancelled' where id = p_order_id;
end;
$$;

create or replace procedure public.restock_product(
  p_product_id bigint,
  p_supplier_id bigint,
  p_quantity integer,
  p_size text default null
)
language plpgsql
set search_path = ''
as $$
declare
  v_size text := nullif(btrim(p_size), '');
begin
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Restock quantity must be more than 0.' using errcode = 'JB400';
  end if;
  if p_supplier_id is not null and not exists (select 1 from public.suppliers where id = p_supplier_id) then
    raise exception 'Supplier % does not exist.', p_supplier_id using errcode = 'JB400';
  end if;
  -- Lock the product first, like place_order does, so the two can't deadlock.
  perform 1 from public.products where id = p_product_id for update;
  if not found then
    raise exception 'Product % does not exist.', p_product_id using errcode = 'JB404';
  end if;

  if exists (select 1 from public.product_sizes where product_id = p_product_id) then
    update public.product_sizes
      set stock = stock + p_quantity
      where product_id = p_product_id and size = v_size;
    if not found then
      raise exception 'Choose one of this product''s sizes.' using errcode = 'JB400';
    end if;
  else
    update public.products set stock = stock + p_quantity where id = p_product_id;
    v_size := null;
  end if;

  insert into public.stock_movements (product_id, supplier_id, quantity, reason, size)
  values (p_product_id, p_supplier_id, p_quantity, 'restock', v_size);
end;
$$;

-- ---------- functions the API routes call ----------

-- Moves an order forward (shipped, delivered). Cancelling goes through admin_cancel_order.
create or replace function public.admin_set_order_status(p_order_id bigint, p_status text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_status is null or p_status not in ('shipped', 'delivered') then
    raise exception 'Status must be shipped or delivered. Use Cancel to cancel an order.' using errcode = 'JB400';
  end if;
  perform 1 from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order % does not exist.', p_order_id using errcode = 'JB404';
  end if;
  update public.orders set status = p_status where id = p_order_id;
end;
$$;

create or replace function public.admin_cancel_order(p_order_id bigint)
returns void
language plpgsql
set search_path = ''
as $$
begin
  call public.cancel_order(p_order_id);
end;
$$;

create or replace function public.admin_restock(
  p_product_id bigint,
  p_supplier_id bigint,
  p_quantity integer,
  p_size text
) returns void
language plpgsql
set search_path = ''
as $$
begin
  call public.restock_product(p_product_id, p_supplier_id, p_quantity, p_size);
end;
$$;

-- Only the server (secret key) may call these.
revoke execute on procedure public.cancel_order(bigint) from public, anon, authenticated;
revoke execute on procedure public.restock_product(bigint, bigint, integer, text) from public, anon, authenticated;
grant execute on procedure public.cancel_order(bigint) to service_role;
grant execute on procedure public.restock_product(bigint, bigint, integer, text) to service_role;

revoke execute on function public.admin_set_order_status(bigint, text) from public, anon, authenticated;
revoke execute on function public.admin_cancel_order(bigint) from public, anon, authenticated;
revoke execute on function public.admin_restock(bigint, bigint, integer, text) from public, anon, authenticated;
grant execute on function public.admin_set_order_status(bigint, text) to service_role;
grant execute on function public.admin_cancel_order(bigint) to service_role;
grant execute on function public.admin_restock(bigint, bigint, integer, text) to service_role;
