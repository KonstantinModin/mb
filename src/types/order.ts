export const orderStatuses = ['Pending', 'Shipped', 'Delivered', 'Cancelled'] as const;
export type OrderStatus = (typeof orderStatuses)[number];
export type OrderAction = 'advance' | 'cancel';

export interface Order {
  order_id: number;
  user: string | null;
  model: string | null;
  tags: string[];
  order_date: string | null;
  current_status_date: string | null;
  status: OrderStatus | null;
}

export interface OrderSearchFilters {
  model?: string;
  description?: string;
  tags?: string[];
  startDate?: string;
  endDate?: string;
  gears?: number;
}

export interface MatchingCustomer {
  user_id: number;
  name: string;
  order_ids: number[];
}

export interface OrderReportRow {
  product_id: number;
  model: string;
  year: number;
  month: number;
  status: OrderStatus | null;
  order_count: number;
}
