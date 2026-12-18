import { Alert, Button, LinearProgress } from '@mui/material';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import axios from 'axios';
import { useMutation, useQuery } from '@tanstack/react-query';
import { errorMessage } from '@/features/api-client';
import { StatusBadge } from '@/features/orders/order-display';
import type { OrderReportRow } from '@/types/order';
import { downloadOrderReport } from './order-report-export';

const monthFormatter = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export const OrderReport = () => {
  const report = useQuery({
    queryKey: ['order-report'],
    queryFn: () => axios.get<OrderReportRow[]>('/api/orders/report').then(({ data }) => data),
  });
  const exportReport = useMutation({ mutationFn: downloadOrderReport });

  return <>
    <div className="page-heading">
      <div><h1>Order reports</h1><p>Order volumes by vehicle, month and current status.</p></div>
      <Button variant="contained" startIcon={<FileDownloadOutlined />} disabled={!report.data || exportReport.isPending}
        onClick={() => { if (report.data) exportReport.mutate(report.data); }}>
        {exportReport.isPending ? 'Preparing file…' : 'Download Excel'}
      </Button>
    </div>
    {exportReport.isError && <Alert severity="error" onClose={exportReport.reset}>
      Could not download the Excel report. Please try again.
    </Alert>}
    <section className="panel table-panel" aria-labelledby="report-title">
      <div className="panel-heading"><div><h2 id="report-title">12-month order summary</h2><p>Current UTC calendar month and the previous 11 months.</p></div></div>
      {report.isFetching && <LinearProgress aria-label="Loading report" />}
      {report.isError && <Alert severity="error" action={<Button onClick={() => void report.refetch()}>Retry</Button>}>
        {errorMessage(report.error, 'Could not load the report.')}
      </Alert>}
      {report.data && <div className="table-scroll" tabIndex={0} role="region" aria-label="Order report table">
        <table className="data-table">
          <thead><tr>{['Vehicle', 'Month', 'Status', 'Orders'].map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
          <tbody>{report.data.map((row) => <tr key={`${row.product_id}:${row.year}:${row.month}:${row.status}`}>
            <th scope="row">{row.model} <span className="muted">#{row.product_id}</span></th>
            <td>{monthFormatter.format(Date.UTC(row.year, row.month - 1))}</td>
            <td><StatusBadge status={row.status} /></td><td>{row.order_count}</td>
          </tr>)}
          {!report.data.length && <tr><td colSpan={4} className="empty">There are no orders in this period.</td></tr>}</tbody>
        </table>
      </div>}
    </section>
  </>;
};
