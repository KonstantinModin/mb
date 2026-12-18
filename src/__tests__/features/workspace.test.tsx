import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import { Toaster } from 'sonner';
import HomePage from '@/pages';
import { downloadOrderReport } from '@/features/reports/order-report-export';
import type { Order } from '@/types/order';

jest.mock('axios');
jest.mock('@/features/reports/order-report-export');
const api = jest.mocked(axios);
const fixture: Order = {
  order_id: 1, user: 'Jane Smith', model: 'GLA', tags: ['SUV'],
  status: 'Pending', order_date: '2024-01-01T00:00:00Z', current_status_date: '2024-01-01T00:00:00Z',
};

const setup = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><HomePage /><Toaster expand /></QueryClientProvider>);
};

beforeEach(() => jest.resetAllMocks());

it('renders the order information and advances the selected order', async () => {
  let orders: Order[] = [fixture, { ...fixture, order_id: 2 }];
  api.get.mockImplementation(async () => ({ data: orders }));
  api.patch.mockImplementation(async (url) => {
    const orderId = url === '/api/orders/1/status' ? 1 : 2;
    orders = orders.map((order) => order.order_id === orderId ? { ...order, status: 'Shipped' } : order);
    return { data: { order_id: orderId, status: 'Shipped' } };
  });
  setup();
  const table = await screen.findByRole('table');
  const firstOrder = within(table).getByRole('row', { name: /#001/ });
  expect(within(firstOrder).getByText('Jane Smith')).toBeInTheDocument();
  expect(within(firstOrder).getByText('SUV')).toBeInTheDocument();
  expect(within(firstOrder).getByText('Pending')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /next step for order 1/i }));
  await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/orders/1/status', { action: 'advance', expectedStatus: 'Pending' }));
  expect(await within(table).findByText('Shipped')).toBeInTheDocument();
  const firstToast = await screen.findByText('Order #1 moved to Shipped.');
  await waitFor(() => expect(screen.getByRole('button', { name: /next step for order 2/i })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: /next step for order 2/i }));
  expect(await screen.findByText('Order #2 moved to Shipped.')).toBeInTheDocument();
  expect(firstToast).toBeInTheDocument();
});

it('requires confirmation before cancelling and disables actions for terminal orders', async () => {
  api.get.mockResolvedValue({ data: [fixture, { ...fixture, order_id: 2, status: 'Delivered' }] });
  api.patch.mockResolvedValue({ data: { order_id: 1, status: 'Cancelled' } });
  setup();
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel order 1' }));
  expect(api.patch).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Cancel order 2' })).not.toBeInTheDocument();
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel order' }));
  await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/orders/1/status', { action: 'cancel', expectedStatus: 'Pending' }));
});

it('submits the vehicle form with numeric fields and individual tags', async () => {
  const vehicle = { product_id: 28, model: 'GLC', description: 'album title', year: 2022, gears: 8, tags: ['SUV', 'Electric'] };
  const vehicles: typeof vehicle[] = [];
  api.get.mockImplementation(async (url) => ({
    data: url === '/api/product-descriptions' ? ['album title'] : url === '/api/products' ? [...vehicles] : [],
  }));
  api.post.mockImplementation(async () => {
    vehicles.push(vehicle);
    return { data: vehicle };
  });
  setup();
  expect(screen.queryByRole('button', { name: 'Add vehicle' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Vehicles' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add vehicle' }));
  const dialog = within(screen.getByRole('dialog'));
  for (const [label, value] of [['Model', 'GLC'], ['Model year', '2022'], ['Gears', '8'], ['Tags', 'SUV, Electric']]) {
    fireEvent.change(dialog.getByLabelText(new RegExp(`^${label}( \\*)?$`, 'i')), { target: { value } });
  }
  fireEvent.mouseDown(dialog.getByRole('combobox', { name: /description/i }));
  fireEvent.click(await screen.findByRole('option', { name: 'album title' }));
  fireEvent.click(dialog.getByRole('button', { name: 'Add vehicle' }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/products', {
    model: 'GLC', description: 'album title', year: 2022, gears: 8, tags: ['SUV', 'Electric'],
  }));
  const notifications = screen.getByRole('region', { name: /notifications/i });
  expect(await within(notifications).findByText('GLC was added to the vehicle catalog.')).toBeInTheDocument();
  expect(await screen.findByRole('rowheader', { name: 'GLC' })).toBeInTheDocument();
});

it('builds a search from the filters and shows found customers and reports', async () => {
  api.get.mockImplementation(async (url) => {
    if (url.startsWith('/api/orders/search')) return { data: [{ user_id: 1, name: 'Jane Smith', order_ids: [1] }] };
    if (url.endsWith('report')) return { data: [{ product_id: 1, model: 'GLA', status: 'Pending', year: 2024, month: 8, order_count: 2 }] };
    return { data: [] };
  });
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Customer search' }));
  fireEvent.change(screen.getByLabelText('Model (exact match)'), { target: { value: 'GLA' } });
  fireEvent.change(screen.getByLabelText('Tags (comma-separated)'), { target: { value: 'SUV, Electric' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  expect(await screen.findByText('Jane Smith')).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledWith('/api/orders/search?model=GLA&tags=SUV&tags=Electric');
  fireEvent.click(screen.getByRole('button', { name: 'Reports' }));
  expect(await screen.findByText('August 2024')).toBeInTheDocument();
  expect(screen.getByRole('cell', { name: '2' })).toBeInTheDocument();
});

it('explains how to retry when descriptions are unavailable', async () => {
  api.get.mockImplementation(async (url) => {
    if (url === '/api/product-descriptions') throw new Error('Unavailable');
    return { data: [] };
  });
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Vehicles' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add vehicle' }));
  const dialog = within(screen.getByRole('dialog'));
  expect(await dialog.findByText(/Description list is temporarily unavailable/)).toHaveTextContent('Reopen the form to try again.');
  expect(dialog.queryByRole('button', { name: 'Use example' })).not.toBeInTheDocument();
});

it('resets the table scroll when changing the order page or page size', async () => {
  const orders = Array.from({ length: 60 }, (_, index) => ({ ...fixture, order_id: index + 1 }));
  api.get.mockResolvedValue({ data: orders });
  setup();
  const viewport = await screen.findByRole('region', { name: 'Order table' });
  viewport.scrollTop = 250;
  fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }));
  expect(viewport.scrollTop).toBe(0);
  expect(within(viewport).getByRole('rowheader', { name: '#011' })).toBeInTheDocument();

  viewport.scrollTop = 180;
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /rows per page/i }));
  fireEvent.click(await screen.findByRole('option', { name: '50' }));
  expect(viewport.scrollTop).toBe(0);
  expect(within(viewport).getByRole('rowheader', { name: '#001' })).toBeInTheDocument();
  expect(within(viewport).getByRole('rowheader', { name: '#050' })).toBeInTheDocument();
});

it('downloads the same report rows shown in the table', async () => {
  const reportRows = [{ product_id: 1, model: 'GLA', status: 'Pending', year: 2024, month: 8, order_count: 2 }];
  api.get.mockImplementation(async (url) => ({ data: url.endsWith('/report') ? reportRows : [] }));
  jest.mocked(downloadOrderReport).mockResolvedValue(undefined);
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Reports' }));
  expect(await screen.findByText('August 2024')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Download Excel' }));
  await waitFor(() => expect(downloadOrderReport).toHaveBeenCalledWith(reportRows, expect.anything()));
});
