import { getDBConnection, inTransaction } from '@/database/database';
import type { CatalogProduct, Product, ProductInput } from '@/types/product';
import { ApiError } from '../http/api-route';
import { integer, record, tagList, text } from '../http/validation';

const albumsUrl = 'https://jsonplaceholder.typicode.com/albums';

export const parseProduct = (value: unknown): ProductInput => {
  const body = record(value);
  return {
    model: text(body.model, 'model', 100),
    description: text(body.description, 'description', 1000),
    year: integer(body.year, 'year', 1886, new Date().getUTCFullYear() + 1),
    gears: integer(body.gears, 'gears', 1, 100),
    tags: body.tags === undefined ? [] : tagList(body.tags),
  };
};

export const listProductDescriptions = async (): Promise<string[]> => {
  try {
    const response = await fetch(albumsUrl, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) throw new Error(`Album provider returned ${response.status}.`);
    const albums: unknown = await response.json();
    if (!Array.isArray(albums) || !albums.length || !albums.every((album) => typeof album?.title === 'string' && album.title.trim())) {
      throw new Error('Invalid album provider response.');
    }
    return [...new Set(albums.map((album: { title: string }) => album.title))];
  } catch {
    throw new ApiError(502, 'ALBUMS_UNAVAILABLE', 'Description validation is unavailable. Try again shortly.');
  }
};

export const listProducts = async () => {
  const { rows } = await getDBConnection().query<CatalogProduct>(`
    SELECT products.product_id, products.model, products.description, products.year, products.gears,
           COALESCE(array_agg(DISTINCT tags.name ORDER BY tags.name) FILTER (WHERE tags.name IS NOT NULL),
                    ARRAY[]::varchar[]) AS tags
    FROM products
    LEFT JOIN products_tags USING (product_id)
    LEFT JOIN tags USING (tag_id)
    GROUP BY products.product_id
    ORDER BY products.product_id DESC
  `);
  return rows;
};

export const createProduct = async (product: ProductInput): Promise<Product> => {
  const validDescriptions = await listProductDescriptions();
  if (!validDescriptions.includes(product.description)) {
    throw new ApiError(422, 'DESCRIPTION_NOT_FOUND', 'Choose a description from the list.', 'description');
  }

  return inTransaction(async (client) => {
    const inserted = await client.query<{ product_id: number }>(`
      INSERT INTO products (model, description, year, gears)
      VALUES ($1, $2, $3, $4)
      RETURNING product_id
    `, [product.model, product.description, product.year, product.gears]);
    const productId = inserted.rows[0].product_id;
    const tags = [...product.tags].sort((first, second) =>
      first.toLowerCase() < second.toLowerCase() ? -1 : 1);
    const savedTags: string[] = [];
    for (const tag of tags) {
      const match = await client.query<{ tag_id: number; name: string }>(`
        INSERT INTO tags (name) VALUES ($1)
        ON CONFLICT (lower(name)) DO UPDATE SET name = tags.name
        RETURNING tag_id, name
      `, [tag]);
      await client.query('INSERT INTO products_tags (product_id, tag_id) VALUES ($1, $2)', [productId, match.rows[0].tag_id]);
      savedTags.push(match.rows[0].name);
    }
    return { ...product, tags: savedTags, product_id: productId };
  });
};
