import type { OrderStatus } from '@/types/order';

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});

export const formatOrderDate = (value: string | null) => {
  return value ? dateFormatter.format(new Date(value)) : '—';
};

export const StatusBadge = ({ status }: { status: OrderStatus | null }) => {
  return <span className={`status-badge status-${status?.toLowerCase() ?? 'unknown'}`}>
    <span aria-hidden="true" />{status ?? 'Unknown'}
  </span>;
};
