import { apiRoute } from '@/server/http/api-route';
import { listOrders } from '@/server/orders/order-repository';

export default apiRoute('GET', listOrders);
