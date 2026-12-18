BEGIN;

-- Keep the latest recorded status for orders with multiple current entries.
WITH ranked_statuses AS (
  SELECT history_id,
         row_number() OVER (PARTITION BY order_id ORDER BY change_date DESC NULLS LAST, history_id DESC) AS position
  FROM state_history
  WHERE current_state
)
UPDATE state_history
SET current_state = FALSE
FROM ranked_statuses
WHERE state_history.history_id = ranked_statuses.history_id AND ranked_statuses.position > 1;

CREATE UNIQUE INDEX IF NOT EXISTS state_history_one_current_per_order
  ON state_history (order_id) WHERE current_state;
CREATE UNIQUE INDEX IF NOT EXISTS tags_lower_name_unique ON tags (lower(name));

-- Seed data uses explicit IDs. Preserve the sequence position on existing databases.
LOCK TABLE products IN SHARE ROW EXCLUSIVE MODE;
SELECT setval(
  pg_get_serial_sequence('products', 'product_id'),
  GREATEST((SELECT COALESCE(MAX(product_id), 1) FROM products), (SELECT last_value FROM products_product_id_seq)),
  TRUE
);

COMMIT;
