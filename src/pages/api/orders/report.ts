import { apiRoute } from '@/server/http/api-route';
import { getOrderReport } from '@/server/orders/order-repository';

export default apiRoute('GET', getOrderReport);
