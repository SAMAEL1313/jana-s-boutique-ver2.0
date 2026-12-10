-- Check for 20261210120200_admin_order_status_restock.sql. Run in the SQL Editor AFTER applying the migration.
-- Everything runs in one transaction and is rolled back: no data changes.
begin;
do $$
declare
  v_top bigint;
  v_bag bigint;
  v_supplier bigint;
  v_order bigint;
  v_order2 bigint;
  v_failed boolean;
  v_has_payment boolean := exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'orders' and column_name = 'payment_status'
  );
  v_shipping jsonb := '{"firstName":"T","lastName":"T","address":"A","city":"C","province":"P","zip":"1","phone":"1"}';
begin
  -- arrange: a top with sizes, a bag without sizes, a supplier, and two orders
  insert into public.products (name, category, price, stock) values ('Check Top', 'tops', 1000, 0) returning id into v_top;
  perform public.set_product_sizes(v_top, '[{"size":"Small","price":null,"stock":2},{"size":"Medium","price":null,"stock":5}]', 0);
  insert into public.products (name, category, subcategory, price, stock)
    values ('Check Bag', 'accessories', 'handbags', 800, 3) returning id into v_bag;
  insert into public.suppliers (name) values ('Check Supplier') returning id into v_supplier;
  v_order := public.place_order(null, 'check@example.com', 'CHECK-S1', 'BILL-CHECK', v_shipping, 'GCash', 100,
    jsonb_build_array(jsonb_build_object('product_id', v_bag, 'quantity', 1)));
  v_order2 := public.place_order(null, 'check@example.com', 'CHECK-S2', 'BILL-CHECK', v_shipping, 'GCash', 100,
    jsonb_build_array(jsonb_build_object('product_id', v_top, 'quantity', 1, 'size', 'Small')));
  -- With the payment migration applied, an order must be paid before it ships.
  if v_has_payment then
    execute 'update public.orders set payment_status = ''paid'' where id in ($1, $2)' using v_order, v_order2;
  end if;

  -- Skipping a step is refused.
  v_failed := false;
  begin
    update public.orders set status = 'delivered' where id = v_order;
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: pending -> delivered should be refused'; end if;

  -- Forward one step at a time, with the time recorded.
  perform public.admin_set_order_status(v_order, 'shipped');
  if (select status from public.orders where id = v_order) <> 'shipped'
    or (select status_updated_at from public.orders where id = v_order) is null then
    raise exception 'FAIL: the order should be shipped with status_updated_at set';
  end if;
  perform public.admin_set_order_status(v_order, 'delivered');
  if (select status from public.orders where id = v_order) <> 'delivered' then
    raise exception 'FAIL: shipped -> delivered should work';
  end if;
  raise notice 'PASS: pending -> shipped -> delivered works one step at a time, with the time recorded';

  -- Going back is refused.
  v_failed := false;
  begin
    perform public.admin_set_order_status(v_order, 'shipped');
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: delivered -> shipped should be refused'; end if;

  -- The status function doesn't cancel, and an unknown order is reported.
  v_failed := false;
  begin
    perform public.admin_set_order_status(v_order2, 'cancelled');
  exception when sqlstate 'JB400' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: admin_set_order_status should refuse cancelled'; end if;
  v_failed := false;
  begin
    perform public.admin_set_order_status(-1, 'shipped');
  exception when sqlstate 'JB404' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: an unknown order should fail with JB404'; end if;
  raise notice 'PASS: going back, cancelling through the status function, and unknown orders are refused';

  -- A shipped order can be cancelled, and its stock comes back; a delivered one can't.
  perform public.admin_set_order_status(v_order2, 'shipped');
  perform public.admin_cancel_order(v_order2);
  if (select status from public.orders where id = v_order2) <> 'cancelled'
    or (select stock from public.product_sizes where product_id = v_top and size = 'Small') <> 2 then
    raise exception 'FAIL: cancelling a shipped order should work and return its stock';
  end if;
  v_failed := false;
  begin
    perform public.admin_cancel_order(v_order);
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: admin_cancel_order should refuse a delivered order with JB409'; end if;
  raise notice 'PASS: admin_cancel_order cancels a shipped order and refuses a delivered one';

  -- Restock with a size, without a size, and with a supplier.
  perform public.admin_restock(v_top, v_supplier, 4, 'Medium');
  if (select stock from public.product_sizes where product_id = v_top and size = 'Medium') <> 9
    or (select stock from public.products where id = v_top) <> 11 then
    raise exception 'FAIL: restocking Medium by 4 should give 9 and a total of 11';
  end if;
  perform public.admin_restock(v_bag, null, 2, null);
  if (select stock from public.products where id = v_bag) <> 4 then
    raise exception 'FAIL: restocking the bag by 2 should give 4';
  end if;
  if not exists (select 1 from public.stock_movements
                 where product_id = v_top and reason = 'restock' and quantity = 4 and size = 'Medium' and supplier_id = v_supplier) then
    raise exception 'FAIL: the restock should be logged with its size and supplier';
  end if;
  raise notice 'PASS: restock works with and without a size, and logs the supplier';

  -- Bad restocks are refused with clear codes.
  v_failed := false;
  begin
    perform public.admin_restock(v_top, null, 1, null);
  exception when sqlstate 'JB400' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: restocking a sized product without a size should fail with JB400'; end if;
  v_failed := false;
  begin
    perform public.admin_restock(v_bag, null, 0, null);
  exception when sqlstate 'JB400' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: a quantity of 0 should fail with JB400'; end if;
  v_failed := false;
  begin
    perform public.admin_restock(v_bag, -1, 1, null);
  exception when sqlstate 'JB400' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: an unknown supplier should fail with JB400'; end if;
  v_failed := false;
  begin
    perform public.admin_restock(-1, null, 1, null);
  exception when sqlstate 'JB404' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: an unknown product should fail with JB404'; end if;
  raise notice 'PASS: missing size, bad quantity, unknown supplier and unknown product are refused';
end $$;
rollback;
