-- Check for 20261211120000_improvements.sql. Run in the SQL Editor AFTER applying the migration.
-- Everything runs in one transaction and is rolled back: no data changes.
begin;
do $$
declare
  v_top bigint;
  v_bag bigint;
  v_user bigint;
  v_order bigint;
  v_failed boolean;
  v_count integer;
  v_shipping jsonb := '{"firstName":"T","lastName":"T","address":"A","city":"C","province":"P","zip":"1","phone":"1"}';
begin
  -- 1. No GCash reference is on two orders, and a reused one is refused with a clear message.
  if exists (select payment_reference from public.orders where payment_reference is not null
             group by payment_reference having count(*) > 1) then
    raise exception 'FAIL: a GCash reference is still on more than one order';
  end if;
  insert into public.products (name, category, subcategory, price, stock)
    values ('Check Bag', 'accessories', 'handbags', 800, 5) returning id into v_bag;
  v_order := public.place_order(null, 'check@example.com', 'CHECK-I1', 'BILL-CHECK', v_shipping, 'GCash', 100,
    jsonb_build_array(jsonb_build_object('product_id', v_bag, 'quantity', 1)), '99887766554433');
  v_failed := false;
  begin
    perform public.place_order(null, 'check@example.com', 'CHECK-I2', 'BILL-CHECK', v_shipping, 'GCash', 100,
      jsonb_build_array(jsonb_build_object('product_id', v_bag, 'quantity', 1)), '99887766554433');
  exception when sqlstate 'JB409' then v_failed := sqlerrm like '%already used%';
  end;
  if not v_failed then raise exception 'FAIL: a reused GCash reference should be refused'; end if;
  raise notice 'PASS: each GCash reference is used by one order only';

  -- 2. The three foreign-key indexes exist.
  select count(*) into v_count from pg_indexes
    where schemaname = 'public'
      and indexname in ('cart_items_product_id_idx', 'stock_movements_product_id_idx', 'stock_movements_supplier_id_idx');
  if v_count <> 3 then raise exception 'FAIL: expected 3 new foreign-key indexes, found %', v_count; end if;
  raise notice 'PASS: foreign-key indexes exist';

  -- 3. A category that doesn't exist is refused.
  v_failed := false;
  begin
    insert into public.products (name, category, price, stock) values ('Bad', 'shoe', 1, 1);
  exception when foreign_key_violation then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: an unknown category should be refused'; end if;
  v_failed := false;
  begin
    insert into public.products (name, category, subcategory, price, stock) values ('Bad', 'shoes', 'boots', 1, 1);
  exception when foreign_key_violation then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: an unknown subcategory should be refused'; end if;
  raise notice 'PASS: categories and subcategories must exist';

  -- 4. A hidden product can't be bagged or ordered.
  select id into v_user from public.users limit 1;
  if v_user is null then
    insert into public.users (first_name, last_name, email, password_hash)
      values ('Check', 'User', 'check-user@example.com', 'x') returning id into v_user;
  end if;
  update public.products set is_active = false where id = v_bag;
  v_failed := false;
  begin
    perform public.set_cart_line(v_user, v_bag, null, 1, 'add');
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: a hidden product should not go into the bag'; end if;
  v_failed := false;
  begin
    perform public.place_order(null, 'check@example.com', 'CHECK-I3', 'BILL-CHECK', v_shipping, 'GCash', 100,
      jsonb_build_array(jsonb_build_object('product_id', v_bag, 'quantity', 1)));
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: a hidden product should not be ordered'; end if;
  raise notice 'PASS: hidden products cannot be bagged or ordered';

  -- 5. Low stock lists active items under their reorder level only.
  insert into public.products (name, category, price, stock, reorder_level)
    values ('Check Top', 'tops', 500, 0, 5) returning id into v_top;
  perform public.set_product_sizes(v_top,
    '[{"size":"Small","price":null,"stock":2},{"size":"Medium","price":null,"stock":9}]'::jsonb, 0);
  if not exists (select 1 from public.admin_low_stock() where product_id = v_top and size = 'Small')
    or exists (select 1 from public.admin_low_stock() where product_id = v_top and size = 'Medium')
    or exists (select 1 from public.admin_low_stock() where product_id = v_bag) then
    raise exception 'FAIL: low stock should list Small (2 < 5), not Medium (9) or the hidden bag';
  end if;
  raise notice 'PASS: low stock lists active items under the reorder level';

  -- 7. Stock typed in the form is logged as an adjustment, per size.
  if (select sum(quantity) from public.stock_movements where product_id = v_top and reason = 'adjustment') <> 11 then
    raise exception 'FAIL: the first save should log +2 and +9 as adjustments';
  end if;
  perform public.set_product_sizes(v_top,
    '[{"size":"Small","price":null,"stock":5},{"size":"Medium","price":null,"stock":9}]'::jsonb, 0);
  if (select quantity from public.stock_movements
      where product_id = v_top and reason = 'adjustment' and size = 'Small' order by id desc limit 1) <> 3
    or (select count(*) from public.stock_movements where product_id = v_top and reason = 'adjustment') <> 3 then
    raise exception 'FAIL: changing Small from 2 to 5 should log one +3 adjustment and nothing for Medium';
  end if;
  raise notice 'PASS: stock edits in the product form are logged';

  -- 6. Admin changes are in the audit log; sales are not.
  if not exists (select 1 from public.audit_log
                 where table_name = 'products' and row_id = v_bag and action = 'update'
                   and changes ? 'is_active') then
    raise exception 'FAIL: hiding a product should be in the audit log';
  end if;
  if exists (select 1 from public.audit_log
             where table_name = 'products' and row_id = v_bag and action = 'update' and changes ? 'stock') then
    raise exception 'FAIL: stock changes from sales should not be in the audit log';
  end if;
  perform public.admin_set_payment_status(v_order, 'paid');
  if not exists (select 1 from public.audit_log
                 where table_name = 'orders' and row_id = v_order and changes ? 'payment_status') then
    raise exception 'FAIL: marking an order paid should be in the audit log';
  end if;
  raise notice 'PASS: admin changes are logged in audit_log';

  -- 8. Cleanup removes expired reset links and old rate-limit rows.
  update public.users set reset_token_hash = 'check-expired', reset_token_expires = now() - interval '1 hour'
    where id = v_user;
  insert into public.rate_limits (key, count, window_start)
    values ('check:old', 1, now() - interval '2 days');
  perform public.cleanup_expired();
  if exists (select 1 from public.users where reset_token_hash = 'check-expired')
    or exists (select 1 from public.rate_limits where key = 'check:old') then
    raise exception 'FAIL: cleanup_expired should clear expired links and old rate-limit rows';
  end if;
  raise notice 'PASS: cleanup_expired clears expired data';

  -- 9 and 10. Google accounts may have no password; features is gone.
  insert into public.users (first_name, last_name, email, password_hash, google_sub)
    values ('G', 'User', 'check-google@example.com', null, 'check-sub-1');
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'products' and column_name = 'features') then
    raise exception 'FAIL: products.features should be dropped';
  end if;
  raise notice 'PASS: Google accounts and dropped features column';
end;
$$;
rollback;
