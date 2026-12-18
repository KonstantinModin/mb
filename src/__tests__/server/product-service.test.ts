/** @jest-environment node */
import { inTransaction } from '@/database/database';
import { createProduct, listProductDescriptions } from '@/server/products/product-service';

jest.mock('@/database/database');
const product = { model: 'GLA', description: 'valid title', year: 2021, gears: 8, tags: [] };

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

it('rejects a description with different casing before opening a transaction', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json([{ title: 'Valid title' }]));
  await expect(createProduct(product)).rejects.toMatchObject({ status: 422, field: 'description' });
  expect(inTransaction).not.toHaveBeenCalled();
});

it('handles an unavailable provider before opening a transaction', async () => {
  const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 503 }));
  await expect(createProduct(product)).rejects.toMatchObject({ status: 502, code: 'ALBUMS_UNAVAILABLE' });
  expect(fetchMock).toHaveBeenCalledWith('https://jsonplaceholder.typicode.com/albums', { signal: expect.any(AbortSignal) });
  expect(inTransaction).not.toHaveBeenCalled();
});

it('reports malformed provider data as unavailable', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json([{ title: 99 }]));
  await expect(createProduct(product)).rejects.toMatchObject({ status: 502 });
  expect(inTransaction).not.toHaveBeenCalled();
});

it('returns unique upstream titles without changing spelling', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json([{ title: 'First Title' }, { title: 'First Title' }, { title: 'Second title' }]),
  );
  await expect(listProductDescriptions()).resolves.toEqual(['First Title', 'Second title']);
});
