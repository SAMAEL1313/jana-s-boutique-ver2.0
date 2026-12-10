-- Fix 1: two open tabs no longer overwrite each other's bag.
--
-- set_cart replaces the whole bag, so the last tab to save wins. set_cart_line
-- changes one line (one product in one size) and leaves the other lines alone.
-- "add" adds to the quantity already saved, so two tabs that each add 1 end with 2.
-- The quantity is capped at the stock on hand; checkout still checks stock again.
--
-- set_cart stays for now, so a browser still running the old page keeps working
-- while the new code deploys. It can be dropped in a later migration.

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
  v_quantity integer;
begin
  if p_mode not in ('add', 'set') then
    raise exception 'Unknown bag change %.', p_mode using errcode = 'JB400';
  end if;
  if p_quantity is null or p_quantity < 0 or (p_mode = 'add' and p_quantity < 1) then
    raise exception 'Invalid quantity.' using errcode = 'JB400';
  end if;

  select name, stock into v_name, v_stock from public.products where id = p_product_id;
  if not found then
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
