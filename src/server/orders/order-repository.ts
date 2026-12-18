import { getDBConnection, inTransaction } from '@/database/database';
import { destinationFor } from '@/features/orders/order-actions';
import type { MatchingCustomer, Order, OrderAction, OrderReportRow, OrderSearchFilters, OrderStatus } from '@/types/order';
import { ApiError } from '../http/api-route';

type OrderRow = Omit<Order, 'order_date' | 'current_status_date'> & {
  order_date: Date | null;
  current_status_date: Date | null;
};

export const listOrders = async (): Promise<Order[]> => {
  const { rows } = await getDBConnection().query<OrderRow>(`
    SELECT orders.order_id, users.name AS "user", products.model,
           COALESCE(product_tags.names, ARRAY[]::varchar[]) AS tags,
           orders.order_date AT TIME ZONE 'UTC' AS order_date,
           current_history.change_date AT TIME ZONE 'UTC' AS current_status_date,
           states.state_name AS status
    FROM orders
    LEFT JOIN users USING (user_id)
    LEFT JOIN products USING (product_id)
    LEFT JOIN LATERAL (
      SELECT array_agg(DISTINCT tags.name ORDER BY tags.name) AS names
      FROM products_tags
      JOIN tags USING (tag_id)
      WHERE products_tags.product_id = orders.product_id
    ) AS product_tags ON TRUE
    LEFT JOIN state_history AS current_history
      ON current_history.order_id = orders.order_id AND current_history.current_state
    LEFT JOIN states ON states.state_id = current_history.state_id
    ORDER BY orders.order_id
  `);
  return rows.map((row) => ({
    ...row,
    order_date: row.order_date?.toISOString() ?? null,
    current_status_date: row.current_status_date?.toISOString() ?? null,
  }));
};

export const changeOrderStatus = async (input: { orderId: number; expectedStatus: OrderStatus; action: OrderAction }) => {
  const { orderId, expectedStatus, action } = input;
  return inTransaction(async (client) => {
    const order = await client.query('SELECT order_id FROM orders WHERE order_id = $1 FOR UPDATE', [orderId]);
    if (!order.rowCount) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found.');

    const current = await client.query<{ status: OrderStatus }>(`
      SELECT states.state_name AS status
      FROM state_history
      JOIN states USING (state_id)
      WHERE order_id = $1 AND current_state
    `, [orderId]);
    const currentStatus = current.rows[0]?.status;
    if (currentStatus !== expectedStatus) {
      throw new ApiError(409, 'STATUS_CHANGED', 'The order status changed. Review the latest status and try again.');
    }

    const destination = destinationFor(currentStatus, action);
    if (!destination) throw new ApiError(409, 'INVALID_TRANSITION', 'This action is unavailable for the current status.');

    await client.query('UPDATE state_history SET current_state = FALSE WHERE order_id = $1 AND current_state', [orderId]);
    const updated = await client.query<{ current_status_date: Date }>(`
      INSERT INTO state_history (order_id, state_id, current_state, change_date)
      SELECT $1, state_id, TRUE, statement_timestamp() AT TIME ZONE 'UTC'
      FROM states
      WHERE state_name = $2
      RETURNING change_date AT TIME ZONE 'UTC' AS current_status_date
    `, [orderId, destination]);
    if (updated.rowCount !== 1) throw new Error('Exactly one destination status must be configured.');
    return {
      order_id: orderId,
      status: destination,
      current_status_date: updated.rows[0].current_status_date.toISOString(),
    };
  });
};

export const searchCustomers = async (filters: OrderSearchFilters) => {
  const { rows } = await getDBConnection().query<MatchingCustomer>(`
    SELECT users.user_id, users.name, array_agg(orders.order_id ORDER BY orders.order_id) AS order_ids
    FROM orders
    JOIN users USING (user_id)
    JOIN products USING (product_id)
    WHERE ($1::text IS NULL OR products.model = $1)
      AND ($2::text IS NULL OR strpos(lower(products.description), lower($2)) > 0)
      AND ($3::text[] IS NULL OR EXISTS (
        SELECT 1 FROM products_tags
        JOIN tags USING (tag_id)
        WHERE products_tags.product_id = products.product_id
          AND lower(tags.name) = ANY($3)
      ))
      AND ($4::date IS NULL OR orders.order_date >= $4::date)
      AND ($5::date IS NULL OR orders.order_date < $5::date)
      AND ($6::int IS NULL OR products.gears = $6)
    GROUP BY users.user_id, users.name
    ORDER BY users.name, users.user_id
  `, [filters.model ?? null, filters.description ?? null, filters.tags?.map((tag) => tag.toLowerCase()) ?? null,
    filters.startDate ?? null, filters.endDate ?? null, filters.gears ?? null]);
  return rows;
};

export const getOrderReport = async () => {
  const { rows } = await getDBConnection().query<OrderReportRow>(`
    WITH report_window AS (
      SELECT date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AS current_month
    )
    SELECT products.product_id, products.model,
           EXTRACT(YEAR FROM date_trunc('month', orders.order_date))::int AS year,
           EXTRACT(MONTH FROM date_trunc('month', orders.order_date))::int AS month,
           states.state_name AS status, COUNT(*)::int AS order_count
    FROM orders
    JOIN products USING (product_id)
    LEFT JOIN state_history ON state_history.order_id = orders.order_id AND state_history.current_state
    LEFT JOIN states USING (state_id)
    CROSS JOIN report_window
    WHERE orders.order_date >= report_window.current_month - INTERVAL '11 months'
      AND orders.order_date < report_window.current_month + INTERVAL '1 month'
    GROUP BY products.product_id, products.model, date_trunc('month', orders.order_date), states.state_name
    ORDER BY year DESC, month DESC, products.model, products.product_id, status
  `);
  return rows;
};
