-- Improvements from the project review (December 11, 2026).
--
--  1. A GCash reference number can be used for one order only.
--  2. Indexes on the three foreign keys that had none.
--  3. categories and subcategories tables: a product's category must be a real one.
--  4. products.is_active: the admin hides a product instead of deleting it.
--  5. products.reorder_level: the dashboard lists what is running low.
--  6. audit_log: a history of admin changes to products and orders.
--  7. Stock typed in the product form is logged in stock_movements ('adjustment').
--  8. cleanup_expired(): removes old rate-limit rows and expired reset links, nightly.
--  9. Google sign-in: users.google_sub, and password_hash may be empty for Google accounts.
-- 10. The unused products.features column is dropped.

-- ---------- 1. one order per GCash reference ----------

-- Test orders made before this rule share a reference. Keep it on the newest order
-- and clear it on the older ones, so the unique index can be built.
with ranked as (
  select id, row_number() over (partition by payment_reference order by purchase_date desc, id desc) as n
  from public.orders
  where payment_reference is not null
)
update public.orders o set payment_reference = null
  from ranked r
  where r.id = o.id and r.n > 1;

create unique index if not exists orders_payment_reference_key
  on public.orders (payment_reference)
  where payment_reference is not null;

-- ---------- 2. indexes on foreign keys ----------

create index if not exists cart_items_product_id_idx on public.cart_items (product_id);
create index if not exists stock_movements_product_id_idx on public.stock_movements (product_id);
create index if not exists stock_movements_supplier_id_idx on public.stock_movements (supplier_id);

-- ---------- 3. categories ----------

create table if not exists public.categories (
  slug text primary key,
  sort_order integer not null default 0
);

create table if not exists public.subcategories (
  category text not null references public.categories (slug) on update cascade,
  slug text not null,
  sort_order integer not null default 0,
  primary key (category, slug)
);

alter table public.categories enable row level security;
alter table public.subcategories enable row level security;

-- The same list as CATEGORIES in lib/products.ts.
insert into public.categories (slug, sort_order) values
  ('tops', 1), ('bottoms', 2), ('vestments', 3), ('dresses', 4),
  ('perfumes', 5), ('shoes', 6), ('accessories', 7)
on conflict (slug) do nothing;

insert into public.subcategories (category, slug, sort_order) values
  ('vestments', 'capes', 1), ('vestments', 'cloaks', 2), ('vestments', 'robes', 3),
  ('shoes', 'sandals', 1), ('shoes', 'heels', 2), ('shoes', 'flats', 3),
  ('accessories', 'handbags', 1), ('accessories', 'earrings', 2), ('accessories', 'necklace', 3),
  ('accessories', 'bracelets', 4), ('accessories', 'rings', 5)
on conflict (category, slug) do nothing;

-- Any value already in use is kept, so no existing product breaks the new keys.
insert into public.categories (slug, sort_order)
  select distinct category, 99 from public.products
on conflict (slug) do nothing;
insert into public.subcategories (category, slug, sort_order)
  select distinct category, subcategory, 99 from public.products where subcategory is not null
on conflict (category, slug) do nothing;

alter table public.products
  add constraint products_category_fkey
    foreign key (category) references public.categories (slug) on update cascade;
-- When subcategory is null the pair isn't checked (MATCH SIMPLE); the category key above still is.
alter table public.products
  add constraint products_subcategory_fkey
    foreign key (category, subcategory) references public.subcategories (category, slug) on update cascade;

-- ---------- 4 and 5. hide instead of delete; low-stock level ----------

alter table public.products
  add column if not exists is_active boolean not null default true,
  add column if not exists reorder_level integer not null default 5 check (reorder_level >= 0);

-- Products and sizes below their product's reorder level, lowest stock first.
-- Hidden products are left out.
create or replace function public.admin_low_stock()
returns table (product_id bigint, name text, size text, stock integer, reorder_level integer)
language sql
stable
set search_path = ''
as $$
  select p.id, p.name, ps.size, coalesce(ps.stock, p.stock), p.reorder_level
  from public.products p
  left join public.product_sizes ps on ps.product_id = p.id
  where p.is_active
    and coalesce(ps.stock, p.stock) < p.reorder_level
  order by coalesce(ps.stock, p.stock), p.name, ps.sort_order;
$$;

revoke execute on function public.admin_low_stock() from public, anon, authenticated;
grant execute on function public.admin_low_stock() to service_role;

-- ---------- 6. audit log ----------

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id bigint not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  -- insert/delete: the row; update: { column: [old, new] } for each changed column.
  changes jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_created_at_idx on public.audit_log (created_at desc);
alter table public.audit_log enable row level security;

-- Only the admin changes products and order status or payment, so every row here is
-- an admin action. Stock is left out: sales change it constantly, and stock changes
-- have their own history in stock_movements.
create or replace function public.audit_row() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_changes jsonb;
  v_ignore text[] := array['stock', 'updated_at', 'status_updated_at', 'paid_at'];
begin
  if tg_op = 'INSERT' then
    insert into public.audit_log (table_name, row_id, action, changes)
      values (tg_table_name, new.id, 'insert', to_jsonb(new) - v_ignore);
    return null;
  elsif tg_op = 'DELETE' then
    insert into public.audit_log (table_name, row_id, action, changes)
      values (tg_table_name, old.id, 'delete', to_jsonb(old) - v_ignore);
    return null;
  end if;

  v_old := to_jsonb(old) - v_ignore;
  v_new := to_jsonb(new) - v_ignore;
  select jsonb_object_agg(n.key, jsonb_build_array(v_old -> n.key, n.value))
    into v_changes
    from jsonb_each(v_new) n
    where (v_old -> n.key) is distinct from n.value;
  if v_changes is not null then
    insert into public.audit_log (table_name, row_id, action, changes)
      values (tg_table_name, new.id, 'update', v_changes);
  end if;
  return null;
end;
$$;

drop trigger if exists products_audit on public.products;
create trigger products_audit
  after insert or update or delete on public.products
  for each row execute function public.audit_row();

-- Orders are created by customers; only the admin's status and payment changes are logged.
drop trigger if exists orders_audit on public.orders;
create trigger orders_audit
  after update of status, payment_status on public.orders
  for each row execute function public.audit_row();

-- ---------- 7. stock typed in the product form is logged ----------

-- Same as before, plus: every change in stock (per size, or for the product when it
-- has no sizes) is logged in stock_movements with reason 'adjustment'.
create or replace function public.set_product_sizes(p_product_id bigint, p_sizes jsonb, p_stock integer)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_before jsonb;
  v_after jsonb;
begin
  -- Lock the product first, like place_order does, so the two can't deadlock
  -- and two saves of the same product run one after the other.
  perform 1 from public.products where id = p_product_id for update;

  -- Stock before: one entry per size, or one with size '' for a product without sizes.
  select coalesce(jsonb_agg(jsonb_build_object('size', s.size, 'stock', s.stock)), '[]'::jsonb)
    into v_before
    from (
      select size, stock from public.product_sizes where product_id = p_product_id
      union all
      select '', stock from public.products
        where id = p_product_id
          and not exists (select 1 from public.product_sizes where product_id = p_product_id)
    ) s;

  delete from public.product_sizes where product_id = p_product_id;

  insert into public.product_sizes (product_id, size, price, stock, sort_order)
  select p_product_id, btrim(s.size), s.price, s.stock, s.ord
  from rows from (jsonb_to_recordset(coalesce(p_sizes, '[]'::jsonb)) as (size text, price numeric, stock integer))
    with ordinality as s (size, price, stock, ord);

  if not exists (select 1 from public.product_sizes where product_id = p_product_id) then
    update public.products set stock = p_stock where id = p_product_id;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('size', s.size, 'stock', s.stock)), '[]'::jsonb)
    into v_after
    from (
      select size, stock from public.product_sizes where product_id = p_product_id
      union all
      select '', stock from public.products
        where id = p_product_id
          and not exists (select 1 from public.product_sizes where product_id = p_product_id)
    ) s;

  insert into public.stock_movements (product_id, supplier_id, quantity, reason, size)
  select p_product_id, null, coalesce(a.stock, 0) - coalesce(b.stock, 0), 'adjustment',
    nullif(coalesce(a.size, b.size), '')
  from jsonb_to_recordset(v_before) as b (size text, stock integer)
  full join jsonb_to_recordset(v_after) as a (size text, stock integer) on a.size = b.size
  where coalesce(a.stock, 0) <> coalesce(b.stock, 0);
end;
$$;

revoke execute on function public.set_product_sizes(bigint, jsonb, integer) from public, anon, authenticated;
grant execute on function public.set_product_sizes(bigint, jsonb, integer) to service_role;

-- ---------- hidden products can't be bagged or ordered ----------

-- set_cart_line: same as 20261210120000_cart_line.sql, plus the is_active check.
create or replace function public.set_cart_line(
  p_user_id bigint,
  p_product_id bigint,
  p_size text,
  p_quantity integer,
  p_mode text
) returns integer
language plpgsql
set search_path = ''
as $$
declare
  -- '' for products without sizes, as in cart_items.
  v_size text := coalesce(btrim(p_size), '');
  v_name text;
  v_stock integer;
  v_active boolean;
  v_quantity integer;
begin
  if p_mode not in ('add', 'set') then
    raise exception 'Unknown bag change %.', p_mode using errcode = 'JB400';
  end if;
  if p_quantity is null or p_quantity < 0 or (p_mode = 'add' and p_quantity < 1) then
    raise exception 'Invalid quantity.' using errcode = 'JB400';
  end if;

  select name, stock, is_active into v_name, v_stock, v_active from public.products where id = p_product_id;
  if not found or (not v_active and p_quantity > 0) then
    raise exception 'This product is no longer available.' using errcode = 'JB409';
  end if;

  if exists (select 1 from public.product_sizes where product_id = p_product_id) then
    select stock into v_stock from public.product_sizes where product_id = p_product_id and size = v_size;
    if not found then
      raise exception 'Please choose an available size for %.', v_name using errcode = 'JB409';
    end if;
  else
    v_size := '';
  end if;

  if p_mode = 'add' then
    select quantity + p_quantity into v_quantity
      from public.cart_items
      where user_id = p_user_id and product_id = p_product_id and size = v_size;
    v_quantity := coalesce(v_quantity, p_quantity);
  else
    v_quantity := p_quantity;
  end if;
  v_quantity := least(v_quantity, greatest(v_stock, 0));

  if v_quantity < 1 then
    delete from public.cart_items
      where user_id = p_user_id and product_id = p_product_id and size = v_size;
    return 0;
  end if;

  -- One statement, so a change from the other tab can't slip in between.
  -- For "add", the quantity is worked out again from the saved row.
  insert into public.cart_items (user_id, product_id, size, quantity)
    values (p_user_id, p_product_id, v_size, v_quantity)
  on conflict (user_id, product_id, size) do update
    set quantity = case
      when p_mode = 'add' then least(public.cart_items.quantity + p_quantity, greatest(v_stock, 0))
      else excluded.quantity
    end
  returning quantity into v_quantity;

  return v_quantity;
end;
$$;

revoke execute on function public.set_cart_line(bigint, bigint, text, integer, text) from public, anon, authenticated;
grant execute on function public.set_cart_line(bigint, bigint, text, integer, text) to service_role;

-- place_order: same as 20261210120300_payment_confirmation.sql, plus a clear message
-- for a reused GCash reference and the is_active check.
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
  v_reference text := nullif(btrim(p_payment_reference), '');
  v_constraint text;
begin
  if v_reference is not null
    and exists (select 1 from public.orders where payment_reference = v_reference) then
    raise exception 'This GCash reference number was already used for another order.' using errcode = 'JB409';
  end if;

  begin
    insert into public.orders (
      order_number, billing_id, user_id, email, first_name, last_name, address,
      city, province, zip, phone, country, payment_method, payment_reference, shipping_cost, total_amount
    ) values (
      p_order_number, p_billing_id, p_user_id, p_email,
      p_shipping ->> 'firstName', p_shipping ->> 'lastName', p_shipping ->> 'address',
      p_shipping ->> 'city', p_shipping ->> 'province', p_shipping ->> 'zip',
      p_shipping ->> 'phone', coalesce(p_shipping ->> 'country', 'Philippines'),
      p_payment_method, v_reference, p_shipping_cost, 0
    )
    returning id into v_order_id;
  exception when unique_violation then
    -- Two checkouts with the same reference at the same moment: the index stops the second.
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'orders_payment_reference_key' then
      raise exception 'This GCash reference number was already used for another order.' using errcode = 'JB409';
    end if;
    raise;
  end;

  for v_line in select * from jsonb_array_elements(p_items) loop
    v_quantity := (v_line ->> 'quantity')::integer;
    v_size := nullif(btrim(v_line ->> 'size'), '');

    -- Lock the row so concurrent orders can't oversell.
    select * into v_product from public.products
      where id = (v_line ->> 'product_id')::bigint
      for update;
    if not found or not v_product.is_active then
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

-- ---------- 8. nightly cleanup ----------

create or replace function public.cleanup_expired() returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.rate_limits where window_start < now() - interval '1 day';
  update public.users
    set reset_token_hash = null, reset_token_expires = null
    where reset_token_expires < now();
end;
$$;

revoke execute on function public.cleanup_expired() from public, anon, authenticated;
grant execute on function public.cleanup_expired() to service_role;

-- Schedule it with pg_cron where the database has it (Supabase does). If it can't be
-- scheduled, the rest of this migration still applies; run the function by hand.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('jb-cleanup-expired', '17 19 * * *', 'select public.cleanup_expired()');
    raise notice 'Scheduled cleanup_expired() nightly at 3:17 AM Manila time.';
  else
    raise notice 'pg_cron is not available here; run select public.cleanup_expired(); by hand.';
  end if;
exception when others then
  raise notice 'Could not schedule cleanup_expired() (%); run it by hand.', sqlerrm;
end;
$$;

-- ---------- 9. Google sign-in ----------

alter table public.users
  add column if not exists google_sub text unique;
-- Accounts created with Google have no password until they set one.
alter table public.users
  alter column password_hash drop not null;

-- ---------- 10. drop the unused features column ----------

alter table public.products drop column if exists features;
