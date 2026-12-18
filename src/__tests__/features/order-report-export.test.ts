/** @jest-environment node */
import { buildOrderReportRows, orderReportSheetOptions } from '@/features/reports/order-report-export';

it('maps the report to Excel cells with native dates and numeric counts', () => {
  const [headers, firstRow] = buildOrderReportRows([
    { product_id: 12, model: '=Test', year: 2026, month: 12, status: null, order_count: 42 },
  ]);
  expect(headers).toEqual(['Vehicle', 'Month', 'Status', 'Orders'].map(
    (label) => expect.objectContaining({ type: String, value: label }),
  ));
  expect(firstRow).toEqual([
    { type: String, value: '=Test #12' },
    { type: Date, value: new Date('2026-12-01T00:00:00.000Z'), format: 'mmmm yyyy' },
    { type: String, value: 'Unknown' },
    { type: Number, value: 42 },
  ]);
  expect(orderReportSheetOptions(1)).toMatchObject({ stickyRowsCount: 1, autoFilter: { to: { row: 2, column: 4 } } });
});

it('provides column headers for an empty report', () => {
  expect(buildOrderReportRows([])).toHaveLength(1);
});
