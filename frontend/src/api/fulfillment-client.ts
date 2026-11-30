import type { components } from './fulfillment-schema'
import { serviceApi } from './transport'

type Schema = components['schemas']
export type ProductionOrder = Schema['ProductionOrder']
export type DispatchOrder = Schema['DispatchOrder']
export type Driver = Schema['Driver']
export type Outcome = Schema['DeliveryResult']['outcome']
export type ProductionAction = 'start' | 'prepare' | 'pack'

const { read, write } = serviceApi('/api/fulfillment/v1')
const filter = (date: string, page = 1) =>
  '?' + new URLSearchParams({ delivery_date: date, page: String(page) })

export const fulfillmentApi = {
  production: (date: string, page: number) =>
    read<Schema['PaginatedProductionOrderList']>('/production/' + filter(date, page)),
  portions: (date: string) =>
    read<Schema['ProductionPortion'][]>('/production/summary/' + filter(date)),
  advance: (id: string, action: ProductionAction) =>
    write<Schema['ProductionStartAccepted'] | ProductionOrder>(`/production/${id}/${action}/`),
  deliveries: (date: string, page: number) =>
    read<Schema['PaginatedDispatchOrderList']>('/deliveries/' + filter(date, page)),
  summary: (date: string) => read<Schema['DeliverySummary']>('/deliveries/summary/' + filter(date)),
  drivers: () => read<Driver[]>('/deliveries/drivers/'),
  assign: (id: string, driverId: string, previous: string | null) =>
    write<Schema['Delivery']>(`/deliveries/${id}/assign/`, {
      driver_id: driverId,
      previous_driver_id: previous,
    }),
  contact: (id: string) => read<Schema['Contact']>(`/deliveries/${id}/contact/`),
  complete: (id: string, outcome: Outcome) =>
    write<Schema['Delivery']>(`/deliveries/${id}/result/`, { outcome }),
}
