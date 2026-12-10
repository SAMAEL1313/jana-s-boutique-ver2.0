# Fixes 1 to 4 and UI changes (December 10, 2026)

This file lists what changed, how to apply it, and what still has to be checked on the leader's computer.

## How to apply (in this order)

The database changes must go in **before** the new code is deployed. The new checkout sends a payment reference that only the new `place_order` accepts. The old code keeps working with the new database, so applying the migrations first is safe.

1. Supabase → SQL Editor. Before anything else, run this and save the output (it is the "before" record for fix 3):
   `select status, count(*) from orders group by status;`
2. For each pair below, in order: paste the migration → Run, then paste its check → Run. Every check should print only `PASS` notices. A check runs in one transaction and rolls back, so it changes no data.
   1. `supabase/migrations/20261210120000_cart_line.sql`, then `supabase/checks/20261210120000_cart_line.sql`
   2. `supabase/migrations/20261210120100_restock_on_cancel.sql`, then `supabase/checks/20261210120100_restock_on_cancel.sql`
   3. `supabase/migrations/20261210120200_admin_order_status_restock.sql`, then `supabase/checks/20261210120200_admin_order_status_restock.sql`
   4. `supabase/migrations/20261210120300_payment_confirmation.sql`, then `supabase/checks/20261210120300_payment_confirmation.sql`
3. On the leader's computer: `npm install`, `npm run typecheck`, `npm run lint`, `npm test`. Save the output for Section 16.2.
4. Commit and push, so Vercel deploys the new code.
5. Click through the screens listed under "Still to check" below.

If a migration ever has to be run again, run it and every migration after it, in order. Running only `..._restock_on_cancel.sql` again, for example, would put back an older version of the status rules and of `place_order`.

## What changed

### Fix 1: two tabs no longer overwrite the bag
- New function `set_cart_line`: changes one line of the bag (one product in one size). "add" adds to what is saved, so two tabs that each add 1 end with 2. The quantity is capped at the stock on hand.
- New route `PATCH /api/cart`. `CartContext` now sends one change per action instead of the whole bag, and reloads the bag when you switch back to the tab.
- `set_cart` and `PUT /api/cart` are still there for pages loaded before the update. They can be removed later.

### Fix 2: cancelling returns stock (and sales are logged)
- Trigger `orders_restock_on_cancel`: when an order becomes cancelled, each line goes back to its size (or to `products.stock` for products without sizes) and is logged in `stock_movements` with reason `cancel`.
- Trigger `orders_check_status`: a cancelled order can't change status again, and a delivered order can't be cancelled, even through a direct UPDATE.
- If a line's size was removed after the order, the cancel stops with an error naming the product and size. Lines whose product was deleted are skipped.
- `place_order` now logs each line as a `sale` in `stock_movements`. Sales are negative and restocks and cancels are positive, so the sum is the net change.
- `stock_movements.product_id` is now set to null when a product is deleted, like `order_items`. Without this, any product that had ever sold could not be deleted.
- `admin_stats` leaves cancelled orders out of items sold, order count and earnings.
- Orders cancelled before this migration were left alone (no stock returned).

### Fix 4: admin screens for order status and restocks
- Status rules: pending → shipped → delivered, one step at a time. Cancel is allowed while pending or shipped.
- `orders.status_updated_at` records when the status last changed.
- `cancel_order` and `restock_product` now raise error codes (JB400, JB404, JB409) that the screens show as messages.
- Function wrappers the API can call: `admin_set_order_status`, `admin_cancel_order`, `admin_restock`.
- New routes, all admin only: `PATCH /api/admin/orders/[id]`, `POST /api/admin/orders/[id]/cancel`, `POST /api/admin/restock`, `GET /api/admin/suppliers`.
- Orders page: five columns (Order with total, Customer, Items, Payment, Status), a status select that only offers the next step, and a Cancel order button with a confirmation.
- Products page: a Restock button (+) on each row opens a form with size, quantity and an optional supplier.
- Customer profile and the admin customer page show each order's status.

### Fix 3: payment confirmed by the admin
- New columns on `orders`: `payment_status` (unpaid, paid, refund_due, refunded), `paid_at`, `payment_reference`.
- The migration marks existing shipped and delivered orders as paid (`paid_at` left empty). Pending and cancelled orders stay unpaid.
- Checkout: the GCash window asks for the GCash reference number (digits only, 8 to 20), and the button now reads "Place order". The thank-you page and the receipt email say the payment will be checked before shipping.
- Rules (triggers): an order must be paid before it can be shipped. "Mark as paid" can be undone while the order is pending. Cancelling a paid order sets "refund due", and the admin then marks it "refunded".
- `admin_set_payment_status` and the Payment column buttons: Mark as paid, Undo paid, Mark refunded.
- The customer sees "Awaiting payment confirmation" until the order is marked paid.

### UI changes
- Outline buttons now show a focus ring for keyboard users.
- Minimum text size raised: the wordmark subtitle, the eyebrow labels on product cards and the admin header, and the bag count badge.
- `transition-all` replaced with named properties, and the small menu animations respect reduced-motion settings.
- The splash screen shows on the first visit of a session only, not after every sign-in.
- The profile eyebrow reads "My account" instead of "Welcome back, name".
- Admin layout: the page was 15rem wider than the screen on desktop because of `w-full` plus the sidebar margin. Fixed.
- Admin table headers use normal-case text instead of small tracked capitals.

### Tests
- `lib/orderStatus.test.ts`: status and payment rules, reference number, restock and order-change input.
- `lib/adminRoutes.test.ts`: the new routes with auth and Supabase mocked. Covers signed out (401), customer (403), bad input (400), refused by the database (404/409), and success.
- `lib/cart.test.ts`: bag-change input.
- SQL checks: one per migration (see above).

## Manuscript sections to update after the leader's run
Section 5.2 (remove fixed limits), 13 (new triggers, functions and routes; `cancel_order` notes), 15 (new admin screens and the reference field), 16 (new test cases; tests 8, 18 and 19; the npm test output), 18 (remove fixed items), Appendix A (the four new migration files), and the test count.

## Still to check (not done by the assistant)
- The migrations and checks on the real Supabase project. They were run on a local PostgreSQL copy built from the same migration files, not on Supabase.
- `npm run typecheck`, `lint` and `test` on the leader's computer.
- The screens with real data and the real fonts. Screenshots were taken with fake data and without the Google fonts (the build machine had no access to them).
- `npm run build` (it could not download the Google fonts here).
- The receipt email with the new lines.
