#!/usr/bin/env bash
# Runs every migration and every check against an empty Postgres, then two concurrency tests.
# Used by .github/workflows/ci.yml. Needs psql and PG* variables (PGHOST, PGUSER, PGPASSWORD, PGDATABASE).
set -euo pipefail
cd "$(dirname "$0")/.."
PSQL=(psql -X -q -v ON_ERROR_STOP=1)

"${PSQL[@]}" -f ci/roles.sql
for f in $(ls migrations/*.sql | sort); do
  echo "== migration $(basename "$f")"
  PGOPTIONS='-c client_min_messages=warning' "${PSQL[@]}" -f "$f"
done

for f in $(ls checks/*.sql | sort); do
  echo "== check $(basename "$f")"
  "${PSQL[@]}" -f "$f" 2>&1 | sed 's/^psql:.*NOTICE:  /  /'
done

echo "== concurrency: 30 adds of 1 from 10 sessions at once"
ids=$("${PSQL[@]}" -tA -c "
  with u as (insert into public.users (first_name, last_name, email, password_hash)
             values ('Ci', 'User', 'ci-conc@example.com', 'x') returning id),
       p as (insert into public.products (name, category, subcategory, price, stock)
             values ('Ci Bag', 'accessories', 'handbags', 100, 100) returning id)
  select u.id || ' ' || p.id from u, p;")
read -r user product <<< "$ids"
for i in $(seq 1 10); do
  "${PSQL[@]}" -c "select public.set_cart_line($user, $product, null, 1, 'add'); select public.set_cart_line($user, $product, null, 1, 'add'); select public.set_cart_line($user, $product, null, 1, 'add');" >/dev/null &
done
wait
qty=$("${PSQL[@]}" -tA -c "select quantity from public.cart_items where user_id = $user and product_id = $product")
[ "$qty" = "30" ] || { echo "FAIL: expected 30 in the bag, got $qty"; exit 1; }
echo "  PASS: no add was lost (30)"

echo "== concurrency: two checkouts for the last unit"
last=$("${PSQL[@]}" -tA -c "insert into public.products (name, category, subcategory, price, stock)
  values ('Ci Last', 'accessories', 'handbags', 100, 1) returning id")
ship='{"firstName":"T","lastName":"T","address":"A","city":"C","province":"P","zip":"1","phone":"1"}'
for i in 1 2; do
  ( "${PSQL[@]}" -c "select public.place_order(null, 'ci@example.com', 'CI-LAST-$i', 'B', '$ship', 'GCash', 100,
      jsonb_build_array(jsonb_build_object('product_id', $last, 'quantity', 1)))" >/dev/null 2>&1 \
    && echo ok || echo refused ) > "/tmp/ci-last-$i" &
done
wait
results=$(cat /tmp/ci-last-1 /tmp/ci-last-2 | sort | tr '\n' ' ')
stock=$("${PSQL[@]}" -tA -c "select stock from public.products where id = $last")
[ "$results" = "ok refused " ] && [ "$stock" = "0" ] || { echo "FAIL: expected one order and stock 0, got '$results' stock $stock"; exit 1; }
echo "  PASS: one checkout won, the other was refused, stock is 0"
