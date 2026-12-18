import { apiRoute } from '@/server/http/api-route';
import { parseOrderAction } from '@/server/orders/order-input';
import { changeOrderStatus } from '@/server/orders/order-repository';

export default apiRoute('PATCH', (request) => changeOrderStatus(parseOrderAction(request.query.orderId, request.body)));
