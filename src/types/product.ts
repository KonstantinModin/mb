export interface ProductInput {
  model: string;
  description: string;
  year: number;
  gears: number;
  tags: string[];
}

export interface Product extends ProductInput {
  product_id: number;
}

export type CatalogProduct = Omit<Product, 'description'> & { description: string | null };
