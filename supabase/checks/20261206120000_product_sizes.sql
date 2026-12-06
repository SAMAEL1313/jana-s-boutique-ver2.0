-- Check for 20261206120000_product_sizes.sql. Run in the SQL Editor AFTER applying the migration.
-- Everything runs in one transaction and is rolled back: no data changes.
begin;
do $$
declare
  v_top bigint;
  v_bag bigint;
  v_order bigint;
  v_stock integer;
  v_item public.order_items;
  v_failed boolean;
  v_shipping jsonb := '{"firstName":"T","lastName":"T","address":"A","city":"C","province":"P","zip":"1","phone":"1"}';
begin
  -- Existing products got sizes, with their total unchanged.
  if exists (
    select 1 from public.products p
    where exists (select 1 from public.product_sizes ps where ps.product_id = p.id)
      and p.stock <> (select sum(ps.stock) from public.product_sizes ps where ps.product_id = p.id)
  ) then
    raise exception 'FAIL: a product''s stock is not the total of its sizes';
  end if;
  raise notice 'PASS: every sized product''s stock equals the total of its sizes';

  -- arrange: a top with sizes (Large has its own price) and a bag without sizes
  insert into public.products (name, category, price, stock) values ('Check Top', 'tops', 1000, 0) returning id into v_top;
  perform public.set_product_sizes(v_top,
    '[{"size":"Small","price":null,"stock":2},{"size":"Medium","price":null,"stock":5},{"size":"Large","price":1500,"stock":1}]', 0);
  insert into public.products (name, category, subcategory, price, stock) values ('Check Bag', 'accessories', 'handbags', 800, 3) returning id into v_bag;
  perform public.set_product_sizes(v_bag, '[]', 3);

  select stock into v_stock from public.products where id = v_top;
  if v_stock <> 8 then raise exception 'FAIL: total stock should be 8 after set_product_sizes, got %', v_stock; end if;
  select stock into v_stock from public.products where id = v_bag;
  if v_stock <> 3 then raise exception 'FAIL: a product without sizes should keep p_stock 3, got %', v_stock; end if;
  raise notice 'PASS: set_product_sizes saves sizes and the total';

  -- act: order 2 Small and 1 Large, and 1 bag (a stray size on it is dropped)
  v_order := public.place_order(null, 'check@example.com', 'CHECK-1', 'BILL-CHECK', v_shipping, 'cod', 100,
    jsonb_build_array(
      jsonb_build_object('product_id', v_top, 'quantity', 2, 'size', 'Small'),
      jsonb_build_object('product_id', v_top, 'quantity', 1, 'size', 'Large'),
      jsonb_build_object('product_id', v_bag, 'quantity', 1, 'size', 'Large')
    ));

  -- assert: only the ordered sizes went down; the total follows
  if (select stock from public.product_sizes where product_id = v_top and size = 'Small') <> 0
    or (select stock from public.product_sizes where product_id = v_top and size = 'Medium') <> 5
    or (select stock from public.product_sizes where product_id = v_top and size = 'Large') <> 0 then
    raise exception 'FAIL: expected Small 0, Medium 5, Large 0 after the order';
  end if;
  select stock into v_stock from public.products where id = v_top;
  if v_stock <> 5 then raise exception 'FAIL: top total should be 5, got %', v_stock; end if;
  select stock into v_stock from public.products where id = v_bag;
  if v_stock <> 2 then raise exception 'FAIL: bag stock should be 2, got %', v_stock; end if;
  raise notice 'PASS: place_order lowers only the ordered sizes, and the totals follow';

  select * into v_item from public.order_items where order_id = v_order and size = 'Large' and product_id = v_top;
  if v_item.unit_price <> 1500 then raise exception 'FAIL: Large should cost its own price 1500, got %', v_item.unit_price; end if;
  select * into v_item from public.order_items where order_id = v_order and size = 'Small';
  if v_item.unit_price <> 1000 then raise exception 'FAIL: Small should cost the product price 1000, got %', v_item.unit_price; end if;
  if exists (select 1 from public.order_items where order_id = v_order and product_id = v_bag and size is not null) then
    raise exception 'FAIL: a product without sizes should be saved with no size';
  end if;
  if (select total_amount from public.orders where id = v_order) <> 1000 * 2 + 1500 + 800 + 100 then
    raise exception 'FAIL: order total should be 4400';
  end if;
  raise notice 'PASS: sizes are priced from product_sizes, and the order total is right';

  -- Over a size's stock: refused, even though other sizes have plenty.
  v_failed := false;
  begin
    perform public.place_order(null, 'check@example.com', 'CHECK-2', 'BILL-CHECK', v_shipping, 'cod', 100,
      jsonb_build_array(jsonb_build_object('product_id', v_top, 'quantity', 1, 'size', 'Small')));
  exception when sqlstate 'JB409' then
    v_failed := sqlerrm like 'Not enough stock for Check Top in size Small%';
  end;
  if not v_failed then raise exception 'FAIL: ordering a sold-out size should fail with JB409 naming the size'; end if;

  -- Unknown size and no size: refused.
  v_failed := false;
  begin
    perform public.place_order(null, 'check@example.com', 'CHECK-3', 'BILL-CHECK', v_shipping, 'cod', 100,
      jsonb_build_array(jsonb_build_object('product_id', v_top, 'quantity', 1, 'size', 'XL')));
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: an unknown size should fail with JB409'; end if;

  v_failed := false;
  begin
    perform public.place_order(null, 'check@example.com', 'CHECK-4', 'BILL-CHECK', v_shipping, 'cod', 100,
      jsonb_build_array(jsonb_build_object('product_id', v_top, 'quantity', 1)));
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: no size for a sized product should fail with JB409'; end if;
  if exists (select 1 from public.orders where order_number in ('CHECK-2', 'CHECK-3', 'CHECK-4')) then
    raise exception 'FAIL: a refused order should leave no order behind';
  end if;
  raise notice 'PASS: over-stock, unknown and missing sizes are refused';

  -- Restock one size, logged with its size.
  call public.restock_product(v_top, null, 4, 'Small');
  if (select stock from public.product_sizes where product_id = v_top and size = 'Small') <> 4 then
    raise exception 'FAIL: restocking Small by 4 should give 4';
  end if;
  if not exists (select 1 from public.stock_movements where product_id = v_top and size = 'Small' and quantity = 4) then
    raise exception 'FAIL: the restock should be logged with its size';
  end if;
  v_failed := false;
  begin
    call public.restock_product(v_top, null, 1, null);
  exception when others then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: restocking a sized product without a size should fail'; end if;
  raise notice 'PASS: restock_product works per size';

  -- Removing every size: the product falls back to p_stock.
  perform public.set_product_sizes(v_top, '[]', 6);
  select stock into v_stock from public.products where id = v_top;
  if v_stock <> 6 or exists (select 1 from public.product_sizes where product_id = v_top) then
    raise exception 'FAIL: with no sizes left the stock should be p_stock 6, got %', v_stock;
  end if;
  raise notice 'PASS: removing every size falls back to the single stock';
end $$;
rollback;
