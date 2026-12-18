import { apiRoutes } from '@/server/http/api-route';
import { createProduct, listProducts, parseProduct } from '@/server/products/product-service';

export const config = { api: { bodyParser: { sizeLimit: '16kb' } } };
export default apiRoutes({
  GET: listProducts,
  POST: (request) => createProduct(parseProduct(request.body)),
});
