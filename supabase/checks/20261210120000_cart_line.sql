-- Check for 20261210120000_cart_line.sql. Run in the SQL Editor AFTER applying the migration.
-- Everything runs in one transaction and is rolled back: no data changes.
begin;
do $$
declare
  v_user bigint;
  v_top bigint;
  v_bag bigint;
  v_qty integer;
  v_failed boolean;
begin
  -- arrange: a customer, a top with sizes (Small 3, Medium 5) and a bag without sizes (stock 2)
  insert into public.users (email, first_name, last_name, password_hash)
    values ('cart-check@example.com', 'Cart', 'Check', 'x') returning id into v_user;
  insert into public.products (name, category, price, stock) values ('Check Top', 'tops', 1000, 0) returning id into v_top;
  perform public.set_product_sizes(v_top, '[{"size":"Small","price":null,"stock":3},{"size":"Medium","price":null,"stock":5}]', 0);
  insert into public.products (name, category, subcategory, price, stock)
    values ('Check Bag', 'accessories', 'handbags', 800, 2) returning id into v_bag;

  -- Two tabs: tab A adds the top, tab B (which loaded the bag before A saved) adds the bag.
  -- With set_cart, B's save would have wiped A's line. Both lines must survive.
  perform public.set_cart_line(v_user, v_top, 'Small', 1, 'add');
  perform public.set_cart_line(v_user, v_bag, null, 1, 'add');
  if (select count(*) from public.cart_items where user_id = v_user) <> 2 then
    raise exception 'FAIL: changes from two tabs should both be in the bag';
  end if;
  raise notice 'PASS: changes to different lines from two tabs both survive (test 8)';

  -- Both tabs add 1 of the same line: the bag ends with 2, not 1.
  perform public.set_cart_line(v_user, v_top, 'Small', 1, 'add');
  select quantity into v_qty from public.cart_items where user_id = v_user and product_id = v_top and size = 'Small';
  if v_qty <> 2 then raise exception 'FAIL: two adds of 1 should give 2, got %', v_qty; end if;
  raise notice 'PASS: two tabs adding the same line add up';

  -- Capped at stock: Small has 3, adding 5 more gives 3.
  v_qty := public.set_cart_line(v_user, v_top, 'Small', 5, 'add');
  if v_qty <> 3 then raise exception 'FAIL: quantity should be capped at stock 3, got %', v_qty; end if;
  v_qty := public.set_cart_line(v_user, v_bag, null, 9, 'set');
  if v_qty <> 2 then raise exception 'FAIL: set should be capped at stock 2, got %', v_qty; end if;
  raise notice 'PASS: quantities are capped at the stock on hand';

  -- "set" makes the line exactly that quantity; 0 removes it.
  v_qty := public.set_cart_line(v_user, v_top, 'Small', 1, 'set');
  if v_qty <> 1 then raise exception 'FAIL: set 1 should give 1, got %', v_qty; end if;
  perform public.set_cart_line(v_user, v_bag, null, 0, 'set');
  if exists (select 1 from public.cart_items where user_id = v_user and product_id = v_bag) then
    raise exception 'FAIL: set 0 should remove the line';
  end if;
  raise notice 'PASS: set changes one line exactly, and 0 removes it';

  -- A stray size on a product without sizes is dropped (saved as '').
  perform public.set_cart_line(v_user, v_bag, 'Large', 1, 'add');
  if not exists (select 1 from public.cart_items where user_id = v_user and product_id = v_bag and size = '') then
    raise exception 'FAIL: a product without sizes should be saved with no size';
  end if;

  -- Sold out: the line is removed instead of saved with 0.
  update public.product_sizes set stock = 0 where product_id = v_top and size = 'Medium';
  v_qty := public.set_cart_line(v_user, v_top, 'Medium', 1, 'add');
  if v_qty <> 0 or exists (select 1 from public.cart_items where user_id = v_user and product_id = v_top and size = 'Medium') then
    raise exception 'FAIL: a sold-out size should not be added';
  end if;
  raise notice 'PASS: sizes are handled (stray size dropped, sold-out size not added)';

  -- Unknown size, missing size and bad input are refused.
  v_failed := false;
  begin
    perform public.set_cart_line(v_user, v_top, 'XL', 1, 'add');
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: an unknown size should fail with JB409'; end if;
  v_failed := false;
  begin
    perform public.set_cart_line(v_user, v_top, null, 1, 'add');
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: no size for a sized product should fail with JB409'; end if;
  v_failed := false;
  begin
    perform public.set_cart_line(v_user, v_top, 'Small', 0, 'add');
  exception when sqlstate 'JB400' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: adding 0 should fail with JB400'; end if;
  raise notice 'PASS: unknown size, missing size and bad quantity are refused';
end $$;
rollback;
