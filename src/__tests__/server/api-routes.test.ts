/** @jest-environment node */
import type { NextApiRequest, NextApiResponse } from 'next';
import orders from '@/pages/api/orders';
import status from '@/pages/api/orders/[orderId]/status';
import search from '@/pages/api/orders/search';
import report from '@/pages/api/orders/report';
import productDescriptions from '@/pages/api/product-descriptions';
import products from '@/pages/api/products';
import { ApiError } from '@/server/http/api-route';
import * as orderRepository from '@/server/orders/order-repository';
import * as productService from '@/server/products/product-service';

jest.mock('@/server/orders/order-repository');
jest.mock('@/server/products/product-service', () => ({
  ...jest.requireActual('@/server/products/product-service'),
  createProduct: jest.fn(),
  listProducts: jest.fn(),
  listProductDescriptions: jest.fn(),
}));

type Handler = typeof orders;
const request = async (handler: Handler, method: string, input: {
  query?: NextApiRequest['query']; body?: unknown; contentType?: string;
} = {}) => {
  const mockRequest = {
    method,
    query: input.query ?? {},
    body: input.body,
    headers: input.contentType ? { 'content-type': input.contentType } : {},
  } as NextApiRequest;
  const response = { status: jest.fn().mockReturnThis(), json: jest.fn(), setHeader: jest.fn() };
  await handler(mockRequest, response as unknown as NextApiResponse);
  return response;
};

beforeEach(() => jest.clearAllMocks());

it('returns orders and prevents caching', async () => {
  jest.mocked(orderRepository.listOrders).mockResolvedValue([]);
  const response = await request(orders, 'GET');
  expect(response.status).toHaveBeenCalledWith(200);
  expect(response.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
  expect(response.json).toHaveBeenCalledWith([]);
});

it('answers unsupported methods with 405 and Allow', async () => {
  const response = await request(orders, 'POST');
  expect(response.status).toHaveBeenCalledWith(405);
  expect(response.setHeader).toHaveBeenCalledWith('Allow', 'GET');
  expect(orderRepository.listOrders).not.toHaveBeenCalled();
});

it('uses a generic envelope for unexpected server errors', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    jest.mocked(orderRepository.listOrders).mockRejectedValueOnce(new Error('private database details'));
    const response = await request(orders, 'GET');
    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({ error: {
      code: 'INTERNAL_ERROR', message: expect.not.stringContaining('private database details'),
    } });
  } finally {
    log.mockRestore();
  }
});

it('normalizes search filters and rejects invalid dates or inverted ranges', async () => {
  jest.mocked(orderRepository.searchCustomers).mockResolvedValue([]);
  const query = { tags: ['SUV', 'suv', 'Sedan'], gears: '6', model: ' GLA ', startDate: '2024-02-29', endDate: '2024-03-01' };
  const response = await request(search, 'GET', { query });
  expect(response.status).toHaveBeenCalledWith(200);
  expect(orderRepository.searchCustomers).toHaveBeenCalledWith({
    tags: ['SUV', 'Sedan'], gears: 6, model: 'GLA', startDate: '2024-02-29', endDate: '2024-03-01', description: undefined,
  });
  const invalidDate = await request(search, 'GET', { query: { startDate: '2023-02-29' } });
  const inverted = await request(search, 'GET', { query: { startDate: '2024-03-01', endDate: '2024-03-01' } });
  expect(invalidDate.status).toHaveBeenCalledWith(400);
  expect(inverted.status).toHaveBeenCalledWith(400);
  expect(orderRepository.searchCustomers).toHaveBeenCalledTimes(1);
});

it('returns a report with a successful response', async () => {
  jest.mocked(orderRepository.getOrderReport).mockResolvedValue([]);
  const response = await request(report, 'GET');
  expect(response.status).toHaveBeenCalledWith(200);
  expect(response.json).toHaveBeenCalledWith([]);
});

it('passes validated order actions to the repository and returns conflicts', async () => {
  jest.mocked(orderRepository.changeOrderStatus)
    .mockResolvedValueOnce({ order_id: 8, status: 'Shipped', current_status_date: '2025-01-01T00:00:00.000Z' })
    .mockRejectedValueOnce(new ApiError(409, 'STATUS_CHANGED', 'Order changed.'));
  const input = {
    query: { orderId: '8' }, body: { expectedStatus: 'Pending', action: 'advance' }, contentType: 'application/json',
  };
  const updated = await request(status, 'PATCH', input);
  const conflict = await request(status, 'PATCH', input);
  const invalidId = await request(status, 'PATCH', { ...input, query: { orderId: '-8' } });
  expect(orderRepository.changeOrderStatus).toHaveBeenCalledWith({ orderId: 8, expectedStatus: 'Pending', action: 'advance' });
  expect(updated.status).toHaveBeenCalledWith(200);
  expect(conflict.status).toHaveBeenCalledWith(409);
  expect(invalidId.status).toHaveBeenCalledWith(400);
  expect(orderRepository.changeOrderStatus).toHaveBeenCalledTimes(2);
});

it('requires JSON, validates products, and returns 201 after creation', async () => {
  const input = { model: 'GLA', description: 'album title', year: 2020, gears: 8, tags: [' SUV ', 'suv'] };
  jest.mocked(productService.createProduct).mockResolvedValue({ ...input, tags: ['SUV'], product_id: 28 });
  const unsupported = await request(products, 'POST', { body: input, contentType: 'text/plain' });
  const invalid = await request(products, 'POST', { body: { ...input, gears: 0 }, contentType: 'application/json' });
  const created = await request(products, 'POST', { body: input, contentType: 'application/json; charset=utf-8' });
  expect(unsupported.status).toHaveBeenCalledWith(415);
  expect(invalid.status).toHaveBeenCalledWith(400);
  expect(created.status).toHaveBeenCalledWith(201);
  expect(productService.createProduct).toHaveBeenCalledTimes(1);
  expect(productService.createProduct).toHaveBeenCalledWith({ ...input, tags: ['SUV'] });
});

it('serves allowed descriptions and reports an unavailable provider', async () => {
  jest.mocked(productService.listProductDescriptions)
    .mockResolvedValueOnce(['First Title'])
    .mockRejectedValueOnce(new ApiError(502, 'ALBUMS_UNAVAILABLE', 'Description validation is unavailable.'));
  const ready = await request(productDescriptions, 'GET');
  expect(ready.status).toHaveBeenCalledWith(200);
  expect(ready.json).toHaveBeenCalledWith(['First Title']);
  const unavailable = await request(productDescriptions, 'GET');
  expect(unavailable.status).toHaveBeenCalledWith(502);
});

it('serves the catalog and advertises both permitted product methods', async () => {
  jest.mocked(productService.listProducts).mockResolvedValue([{ product_id: 27, model: 'E-Class',
    description: null, year: 2021, gears: 9, tags: ['Sedan'] }]);
  const catalog = await request(products, 'GET');
  expect(catalog.status).toHaveBeenCalledWith(200);
  expect(catalog.json).toHaveBeenCalledWith([expect.objectContaining({ model: 'E-Class', tags: ['Sedan'] })]);
  const unsupported = await request(products, 'DELETE');
  expect(unsupported.status).toHaveBeenCalledWith(405);
  expect(unsupported.setHeader).toHaveBeenCalledWith('Allow', 'GET, POST');
});

it('returns a field-specific error when an album title is rejected', async () => {
  jest.mocked(productService.createProduct).mockRejectedValueOnce(
    new ApiError(422, 'DESCRIPTION_NOT_FOUND', 'Choose a description from the list.', 'description'),
  );
  const response = await request(products, 'POST', {
    body: { model: 'GLA', description: 'unlisted title', gears: 8, year: 2020 },
    contentType: 'application/json',
  });
  expect(response.status).toHaveBeenCalledWith(422);
  expect(response.json).toHaveBeenCalledWith({
    error: { code: 'DESCRIPTION_NOT_FOUND', message: 'Choose a description from the list.', field: 'description' },
  });
});
