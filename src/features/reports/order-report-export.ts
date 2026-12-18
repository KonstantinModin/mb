import type { Row } from 'write-excel-file/browser';
import type { OrderReportRow } from '@/types/order';

const headers = ['Vehicle', 'Month', 'Status', 'Orders'];

export const orderReportSheetOptions = (rowCount: number) => ({
  sheet: 'Order reports',
  columns: [{ width: 26 }, { width: 22 }, { width: 18 }, { width: 12 }],
  stickyRowsCount: 1,
  autoFilter: { from: { row: 1, column: 1 }, to: { row: rowCount + 1, column: headers.length } },
  showGridLines: false,
});

export const buildOrderReportRows = (report: readonly OrderReportRow[]): Row[] => [
  headers.map((header) => ({
    type: String,
    value: header,
    fontWeight: 'bold',
    backgroundColor: '#11263C',
    textColor: '#FFFFFF',
    height: 24,
  })),
  ...report.map((row): Row => [
    { type: String, value: `${row.model} #${row.product_id}` },
    { type: Date, value: new Date(Date.UTC(row.year, row.month - 1, 1)), format: 'mmmm yyyy' },
    { type: String, value: row.status ?? 'Unknown' },
    { type: Number, value: row.order_count },
  ]),
];

export const downloadOrderReport = async (report: readonly OrderReportRow[]) => {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const date = new Date().toISOString().slice(0, 10);
  await writeExcelFile(buildOrderReportRows(report), orderReportSheetOptions(report.length)).toFile(`orders-report-${date}.xlsx`);
};
