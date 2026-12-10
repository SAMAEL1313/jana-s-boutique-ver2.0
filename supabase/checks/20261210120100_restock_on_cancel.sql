-- Check for 20261210120100_restock_on_cancel.sql. Run in the SQL Editor AFTER applying the migration.
-- Everything runs in one transaction and is rolled back: no data changes.
-- It briefly turns the status-rules trigger off (inside the transaction) to set up a delivered order.
begin;
do $$
declare
  v_top bigint;
  v_bag bigint;
  v_old bigint;
  v_order bigint;
  v_delivered bigint;
  v_missing bigint;
  v_orders_before bigint;
  v_orders_after bigint;
  v_failed boolean;
  v_shipping jsonb := '{"firstName":"T","lastName":"T","address":"A","city":"C","province":"P","zip":"1","phone":"1"}';
begin
  -- arrange: a top with sizes (Small 2, Medium 5), a bag without sizes (stock 3), and a product to delete later
  insert into public.products (name, category, price, stock) values ('Check Top', 'tops', 1000, 0) returning id into v_top;
  perform public.set_product_sizes(v_top, '[{"size":"Small","price":null,"stock":2},{"size":"Medium","price":null,"stock":5}]', 0);
  insert into public.products (name, category, subcategory, price, stock)
    values ('Check Bag', 'accessories', 'handbags', 800, 3) returning id into v_bag;
  insert into public.products (name, category, subcategory, price, stock)
    values ('Check Old', 'accessories', 'handbags', 500, 4) returning id into v_old;

  -- act: order 2 Small and 1 bag
  v_order := public.place_order(null, 'check@example.com', 'CHECK-C1', 'BILL-CHECK', v_shipping, 'GCash', 100,
    jsonb_build_array(
      jsonb_build_object('product_id', v_top, 'quantity', 2, 'size', 'Small'),
      jsonb_build_object('product_id', v_bag, 'quantity', 1)
    ));

  -- assert: each line is logged as a sale (negative quantity)
  if not exists (select 1 from public.stock_movements where product_id = v_top and reason = 'sale' and quantity = -2 and size = 'Small')
    or not exists (select 1 from public.stock_movements where product_id = v_bag and reason = 'sale' and quantity = -1 and size is null) then
    raise exception 'FAIL: each order line should be logged in stock_movements as a sale';
  end if;
  raise notice 'PASS: checkout logs each line as a sale';

  select total_orders into v_orders_before from public.admin_stats();

  -- act: cancel
  call public.cancel_order(v_order);

  -- assert: stock is back on the size and on the bag, the total follows, and it is logged (test 18)
  if (select stock from public.product_sizes where product_id = v_top and size = 'Small') <> 2
    or (select stock from public.products where id = v_top) <> 7
    or (select stock from public.products where id = v_bag) <> 3 then
    raise exception 'FAIL: cancelling should return Small to 2, the top total to 7 and the bag to 3';
  end if;
  if not exists (select 1 from public.stock_movements where product_id = v_top and reason = 'cancel' and quantity = 2 and size = 'Small')
    or not exists (select 1 from public.stock_movements where product_id = v_bag and reason = 'cancel' and quantity = 1 and size is null) then
    raise exception 'FAIL: the returned stock should be logged with reason cancel and its size';
  end if;
  if (select coalesce(sum(quantity), 0) from public.stock_movements where product_id in (v_top, v_bag) and reason in ('sale', 'cancel')) <> 0 then
    raise exception 'FAIL: a sale and its cancel should add up to no change';
  end if;
  raise notice 'PASS: cancelling returns stock per size and without size, and logs it (test 18)';

  select total_orders into v_orders_after from public.admin_stats();
  if v_orders_after <> v_orders_before - 1 then
    raise exception 'FAIL: the dashboard totals should leave the cancelled order out';
  end if;
  raise notice 'PASS: the dashboard totals leave cancelled orders out';

  -- A cancelled order can't change status again, so its stock can't come back twice.
  v_failed := false;
  begin
    update public.orders set status = 'pending' where id = v_order;
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: a cancelled order should not go back to pending'; end if;
  v_failed := false;
  begin
    call public.cancel_order(v_order);
  exception when others then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: cancelling twice should fail'; end if;
  if (select stock from public.products where id = v_bag) <> 3 then
    raise exception 'FAIL: the stock should not come back twice';
  end if;
  raise notice 'PASS: a cancelled order stays cancelled and its stock comes back only once';

  -- A delivered order can't be cancelled, through cancel_order or a direct UPDATE (test 19).
  v_delivered := public.place_order(null, 'check@example.com', 'CHECK-C2', 'BILL-CHECK', v_shipping, 'GCash', 100,
    jsonb_build_array(jsonb_build_object('product_id', v_bag, 'quantity', 1)));
  alter table public.orders disable trigger orders_check_status;
  update public.orders set status = 'delivered' where id = v_delivered;
  alter table public.orders enable trigger orders_check_status;
  v_failed := false;
  begin
    call public.cancel_order(v_delivered);
  exception when others then v_failed := sqlerrm like 'Delivered orders cannot be cancelled%';
  end;
  if not v_failed then raise exception 'FAIL: cancel_order should refuse a delivered order'; end if;
  v_failed := false;
  begin
    update public.orders set status = 'cancelled' where id = v_delivered;
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: a direct UPDATE should not cancel a delivered order'; end if;
  if (select stock from public.products where id = v_bag) <> 2 then
    raise exception 'FAIL: a refused cancel should not return stock';
  end if;
  raise notice 'PASS: delivered orders cannot be cancelled (test 19)';

  -- The size was removed after the order: the cancel stops and nothing changes.
  v_missing := public.place_order(null, 'check@example.com', 'CHECK-C3', 'BILL-CHECK', v_shipping, 'GCash', 100,
    jsonb_build_array(jsonb_build_object('product_id', v_top, 'quantity', 1, 'size', 'Medium')));
  perform public.set_product_sizes(v_top, '[{"size":"Small","price":null,"stock":2}]', 0);
  v_failed := false;
  begin
    call public.cancel_order(v_missing);
  exception when sqlstate 'JB409' then v_failed := sqlerrm like '%size Medium of Check Top no longer exists%';
  end;
  if not v_failed then raise exception 'FAIL: cancelling a line whose size was removed should stop with a clear error'; end if;
  if (select status from public.orders where id = v_missing) <> 'pending'
    or exists (select 1 from public.stock_movements where product_id = v_top and reason = 'cancel' and size = 'Medium') then
    raise exception 'FAIL: the refused cancel should leave the order and the stock unchanged';
  end if;
  raise notice 'PASS: a removed size stops the cancel and changes nothing';

  -- A deleted product's line is skipped; the rest of the order still comes back.
  v_order := public.place_order(null, 'check@example.com', 'CHECK-C4', 'BILL-CHECK', v_shipping, 'GCash', 100,
    jsonb_build_array(
      jsonb_build_object('product_id', v_old, 'quantity', 1),
      jsonb_build_object('product_id', v_bag, 'quantity', 1)
    ));
  delete from public.products where id = v_old;
  if not exists (select 1 from public.stock_movements where product_id is null and reason = 'sale' and quantity = -1) then
    raise exception 'FAIL: deleting a sold product should keep its log rows with no product';
  end if;
  call public.cancel_order(v_order);
  if (select stock from public.products where id = v_bag) <> 2 then
    raise exception 'FAIL: the bag should come back even though another line''s product was deleted';
  end if;
  raise notice 'PASS: a deleted product is skipped, and deleting a sold product keeps its log';
end $$;
rollback;
