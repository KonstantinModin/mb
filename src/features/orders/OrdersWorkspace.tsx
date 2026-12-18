import { Alert, Button, LinearProgress } from '@mui/material';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined';
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import CancelOutlined from '@mui/icons-material/CancelOutlined';
import axios from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorDetails, errorMessage } from '@/features/api-client';
import type { Order, OrderAction } from '@/types/order';
import { OrderTable } from './OrderTable';

const orderQueryKey = ['orders'] as const;

export const OrdersWorkspace = () => {
  const queryClient = useQueryClient();
  const orderQuery = useQuery({
    queryKey: orderQueryKey,
    queryFn: () => axios.get<Order[]>('/api/orders').then(({ data }) => data),
  });
  const orders = orderQuery.data ?? [];
  const changeStatus = useMutation({
    mutationFn: ({ order, action }: { order: Order; action: OrderAction }) =>
    axios.patch<Pick<Order, 'order_id' | 'status' | 'current_status_date'>>(
      `/api/orders/${order.order_id}/status`, { action, expectedStatus: order.status },
    ).then(({ data }) => data),
    onSuccess: async (updated) => {
      queryClient.setQueryData<Order[]>(orderQueryKey, (previous) =>
        (previous ?? []).map((order) => order.order_id === updated.order_id ? { ...order, ...updated } : order));
      toast.success(`Order #${updated.order_id} moved to ${updated.status}.`);
      await Promise.all([queryClient.invalidateQueries({ queryKey: orderQueryKey }), queryClient.invalidateQueries({ queryKey: ['order-report'] })]);
    },
    onError: (error) => {
      if (apiErrorDetails(error)?.code === 'STATUS_CHANGED') void queryClient.invalidateQueries({ queryKey: orderQueryKey });
    },
  });

  const cards = [
    { label: 'Total orders', value: orders.length, Icon: Inventory2Outlined, tone: 'all' },
    { label: 'Pending', value: orders.filter((order) => order.status === 'Pending').length, Icon: ScheduleOutlined, tone: 'pending' },
    { label: 'Shipped', value: orders.filter((order) => order.status === 'Shipped').length, Icon: LocalShippingOutlined, tone: 'shipped' },
    { label: 'Delivered', value: orders.filter((order) => order.status === 'Delivered').length, Icon: CheckCircleOutlineRounded, tone: 'delivered' },
    { label: 'Cancelled', value: orders.filter((order) => order.status === 'Cancelled').length, Icon: CancelOutlined, tone: 'cancelled' },
  ];

  return <>
    <div className="page-heading">
      <div><h1>Mercedes-Benz Orders</h1><p>Manage vehicle orders and track fulfilment.</p></div>
    </div>
    <div className="metrics" aria-label="Order totals">
      {cards.map(({ label, value, Icon, tone }) => <article className="metric" key={label}>
        <span className={`metric-icon metric-${tone}`}><Icon fontSize="small" /></span>
        <span className="metric-value">{orderQuery.data ? value : '—'}</span>
        <span className="metric-label">{label}</span>
      </article>)}
    </div>
    <section className="panel table-panel" aria-labelledby="orders-title">
      <div className="panel-heading"><div><h2 id="orders-title">All orders</h2><p>Dates are shown in UTC.</p></div></div>
      {changeStatus.isError && <Alert severity="error" onClose={changeStatus.reset}>
        {errorMessage(changeStatus.error, 'Could not update the order.')}
      </Alert>}
      {orderQuery.isFetching && <LinearProgress aria-label="Loading orders" />}
      {orderQuery.isError && <Alert severity="error" action={<Button onClick={() => void orderQuery.refetch()}>Retry</Button>}>
        {errorMessage(orderQuery.error, 'Could not load orders.')}
      </Alert>}
      {orderQuery.data && <OrderTable orders={orders} pending={changeStatus.isPending}
        onAction={(order, action) => changeStatus.mutate({ order, action })} />}
    </section>
  </>;
};
