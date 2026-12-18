import { apiRoute } from '@/server/http/api-route';
import { listProductDescriptions } from '@/server/products/product-service';

export default apiRoute('GET', listProductDescriptions);
