import { apiRoute } from '@/server/http/api-route';
import { parseSearch } from '@/server/orders/order-input';
import { searchCustomers } from '@/server/orders/order-repository';

export default apiRoute('GET', (request) => searchCustomers(parseSearch(request.query)));
