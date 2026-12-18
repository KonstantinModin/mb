import { orderStatuses, type OrderSearchFilters, type OrderStatus } from '@/types/order';
import { calendarDate, integer, invalid, record, tagList, text } from '../http/validation';

export const parseOrderAction = (orderIdValue: unknown, body: unknown) => {
  const orderId = integer(orderIdValue, 'orderId', 1, 2147483647);
  const { action, expectedStatus } = record(body);
  if (action !== 'advance' && action !== 'cancel') invalid('action', 'Choose advance or cancel.');
  if (typeof expectedStatus !== 'string' || !orderStatuses.includes(expectedStatus as OrderStatus)) {
    invalid('expectedStatus', 'Provide the order status shown before taking action.');
  }
  return { orderId, action, expectedStatus: expectedStatus as OrderStatus } as const;
};

export const parseSearch = (query: Record<string, string | string[] | undefined>): OrderSearchFilters => {
  const filters: OrderSearchFilters = {
    model: query.model === undefined ? undefined : text(query.model, 'model', 100),
    description: query.description === undefined ? undefined : text(query.description, 'description', 1000),
    tags: query.tags === undefined ? undefined : tagList([query.tags].flat()),
    startDate: query.startDate === undefined ? undefined : calendarDate(query.startDate, 'startDate'),
    endDate: query.endDate === undefined ? undefined : calendarDate(query.endDate, 'endDate'),
    gears: query.gears === undefined ? undefined : integer(query.gears, 'gears', 1, 100),
  };
  if (filters.startDate && filters.endDate && filters.startDate >= filters.endDate) {
    invalid('endDate', 'End date must be after start date.');
  }
  return filters;
};
