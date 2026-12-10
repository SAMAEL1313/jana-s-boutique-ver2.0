-- Check for 20261210120300_payment_confirmation.sql. Run in the SQL Editor AFTER applying the migration.
-- Everything runs in one transaction and is rolled back: no data changes.
begin;
do $$
declare
  v_bag bigint;
  v_order bigint;
  v_order2 bigint;
  v_failed boolean;
  v_shipping jsonb := '{"firstName":"T","lastName":"T","address":"A","city":"C","province":"P","zip":"1","phone":"1"}';
begin
  -- Existing orders: none that were shipped or delivered is still unpaid.
  if exists (select 1 from public.orders where status in ('shipped', 'delivered') and payment_status = 'unpaid') then
    raise exception 'FAIL: shipped and delivered orders should have been marked paid';
  end if;
  raise notice 'PASS: existing shipped and delivered orders count as paid';

  -- arrange
  insert into public.products (name, category, subcategory, price, stock)
    values ('Check Bag', 'accessories', 'handbags', 800, 5) returning id into v_bag;

  -- A new order saves the reference and starts unpaid.
  v_order := public.place_order(null, 'check@example.com', 'CHECK-P1', 'BILL-CHECK', v_shipping, 'GCash', 100,
    jsonb_build_array(jsonb_build_object('product_id', v_bag, 'quantity', 1)), '1234567890123');
  if (select payment_status from public.orders where id = v_order) <> 'unpaid'
    or (select payment_reference from public.orders where id = v_order) <> '1234567890123' then
    raise exception 'FAIL: a new order should be unpaid with its reference saved';
  end if;
  -- The old call without a reference still works (until the new checkout is deployed).
  v_order2 := public.place_order(null, 'check@example.com', 'CHECK-P2', 'BILL-CHECK', v_shipping, 'GCash', 100,
    jsonb_build_array(jsonb_build_object('product_id', v_bag, 'quantity', 1)));
  if (select payment_reference from public.orders where id = v_order2) is not null then
    raise exception 'FAIL: an order placed without a reference should have none';
  end if;
  -- A badly formed reference is refused by the column check.
  v_failed := false;
  begin
    perform public.place_order(null, 'check@example.com', 'CHECK-P3', 'BILL-CHECK', v_shipping, 'GCash', 100,
      jsonb_build_array(jsonb_build_object('product_id', v_bag, 'quantity', 1)), 'ABC123');
  exception when check_violation then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: a reference that is not 8 to 20 digits should be refused'; end if;
  raise notice 'PASS: new orders start unpaid and keep a valid reference';

  -- Can't ship before payment.
  v_failed := false;
  begin
    perform public.admin_set_order_status(v_order, 'shipped');
  exception when sqlstate 'JB409' then v_failed := sqlerrm like 'Mark the payment as received%';
  end;
  if not v_failed then raise exception 'FAIL: shipping an unpaid order should be refused'; end if;
  raise notice 'PASS: an unpaid order cannot be shipped';

  -- Mark as paid, undo, mark again: paid_at follows.
  perform public.admin_set_payment_status(v_order, 'paid');
  if (select paid_at from public.orders where id = v_order) is null then
    raise exception 'FAIL: marking paid should set paid_at';
  end if;
  perform public.admin_set_payment_status(v_order, 'unpaid');
  if (select payment_status from public.orders where id = v_order) <> 'unpaid'
    or (select paid_at from public.orders where id = v_order) is not null then
    raise exception 'FAIL: undo should set unpaid and clear paid_at';
  end if;
  perform public.admin_set_payment_status(v_order, 'paid');
  raise notice 'PASS: mark as paid and undo work while pending';

  -- Once shipped, paid is final.
  perform public.admin_set_order_status(v_order, 'shipped');
  v_failed := false;
  begin
    perform public.admin_set_payment_status(v_order, 'unpaid');
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: undoing payment on a shipped order should be refused'; end if;
  raise notice 'PASS: payment cannot be undone after shipping';

  -- Cancelling a paid order sets refund_due; then refunded.
  perform public.admin_cancel_order(v_order);
  if (select payment_status from public.orders where id = v_order) <> 'refund_due' then
    raise exception 'FAIL: cancelling a paid order should set refund_due';
  end if;
  perform public.admin_set_payment_status(v_order, 'refunded');
  if (select payment_status from public.orders where id = v_order) <> 'refunded' then
    raise exception 'FAIL: refund_due -> refunded should work';
  end if;
  raise notice 'PASS: cancelling a paid order sets refund due, then refunded';

  -- An unpaid order cancelled stays unpaid and can't be marked paid or refunded.
  perform public.admin_cancel_order(v_order2);
  if (select payment_status from public.orders where id = v_order2) <> 'unpaid' then
    raise exception 'FAIL: a cancelled unpaid order should stay unpaid';
  end if;
  v_failed := false;
  begin
    perform public.admin_set_payment_status(v_order2, 'paid');
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: a cancelled order should not be marked paid'; end if;
  v_failed := false;
  begin
    perform public.admin_set_payment_status(v_order2, 'refunded');
  exception when sqlstate 'JB409' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: an unpaid order should not be marked refunded'; end if;
  v_failed := false;
  begin
    perform public.admin_set_payment_status(v_order2, 'refund_due');
  exception when sqlstate 'JB400' then v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: refund_due should only be set by cancelling'; end if;
  raise notice 'PASS: payment changes that do not fit the order are refused';
end $$;
rollback;
