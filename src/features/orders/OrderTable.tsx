import { useRef, useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TablePagination } from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import type { Order, OrderAction } from '@/types/order';
import { destinationFor } from './order-actions';
import { formatOrderDate, StatusBadge } from './order-display';

interface OrderTableProps {
  orders: Order[];
  pending: boolean;
  onAction: (order: Order, action: OrderAction) => void;
}

export const OrderTable = ({ orders, pending, onAction }: OrderTableProps) => {
  const tableViewport = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [cancelOrder, setCancelOrder] = useState<Order | null>(null);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(orders.length / pageSize) - 1));
  const visibleOrders = orders.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  const changePage = (nextPage: number) => {
    setPage(nextPage);
    if (tableViewport.current) tableViewport.current.scrollTop = 0;
  };

  return <>
    <div className="table-scroll" ref={tableViewport} tabIndex={0} role="region" aria-label="Order table">
      <table className="data-table orders-table">
        <thead><tr>{['Order ID', 'User', 'Model', 'Tags', 'Order date', 'Status date', 'Status', 'Action', 'Cancel']
          .map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
        <tbody>
          {visibleOrders.map((order) => {
            const nextStatus = destinationFor(order.status, 'advance');
            const canCancel = destinationFor(order.status, 'cancel') !== null;
            return <tr key={order.order_id}>
              <th scope="row" className="order-id">#{String(order.order_id).padStart(3, '0')}</th>
              <td className="strong-cell">{order.user ?? '—'}</td>
              <td>{order.model ?? '—'}</td>
              <td>{order.tags.length ? <ul className="tag-list">
                {order.tags.map((tag) => <li key={tag}>{tag}</li>)}
              </ul> : '—'}</td>
              <td className="date-cell">{formatOrderDate(order.order_date)}</td>
              <td className="date-cell">{formatOrderDate(order.current_status_date)}</td>
              <td><StatusBadge status={order.status} /></td>
              <td>{nextStatus
                ? <Button size="small" variant="outlined" disabled={pending} endIcon={<ArrowForwardRounded />}
                    onClick={() => onAction(order, 'advance')} aria-label={`Next step for order ${order.order_id}: ${nextStatus}`}>
                    Next step
                  </Button>
                : <span className="muted">—</span>}</td>
              <td>{canCancel
                ? <Button size="small" color="error" disabled={pending} onClick={() => setCancelOrder(order)}
                    aria-label={`Cancel order ${order.order_id}`}>Cancel</Button>
                : <span className="muted">—</span>}</td>
            </tr>;
          })}
          {!visibleOrders.length && <tr><td className="empty" colSpan={9}>No orders to display.</td></tr>}
        </tbody>
      </table>
    </div>
    {!!orders.length && <TablePagination className="orders-pagination" component="div" count={orders.length} page={currentPage} rowsPerPage={pageSize}
      rowsPerPageOptions={[10, 25, 50]} onPageChange={(_, nextPage) => changePage(nextPage)}
      onRowsPerPageChange={(event) => { setPageSize(Number(event.target.value)); changePage(0); }} />}
    {cancelOrder && <Dialog open onClose={() => setCancelOrder(null)} aria-labelledby="cancel-title">
      <DialogTitle id="cancel-title">Cancel order #{cancelOrder.order_id}?</DialogTitle>
      <DialogContent>This moves the order to Cancelled and ends its lifecycle.</DialogContent>
      <DialogActions>
        <Button onClick={() => setCancelOrder(null)} autoFocus>Keep order</Button>
        <Button color="error" variant="contained" disabled={pending} onClick={() => {
          onAction(cancelOrder, 'cancel');
          setCancelOrder(null);
        }}>Cancel order</Button>
      </DialogActions>
    </Dialog>}
  </>;
};
