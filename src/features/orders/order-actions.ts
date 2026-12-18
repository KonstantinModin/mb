import type { OrderAction, OrderStatus } from '@/types/order';

const nextStatus: Record<OrderStatus, OrderStatus | null> = {
  Pending: 'Shipped',
  Shipped: 'Delivered',
  Delivered: null,
  Cancelled: null,
};

export const destinationFor = (status: OrderStatus | null, action: OrderAction): OrderStatus | null => {
  if (!status || !nextStatus[status]) return null;
  return action === 'cancel' ? 'Cancelled' : nextStatus[status];
};
