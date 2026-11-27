// Read-only presentation of the frozen role DTO. Never prices an order or wages.
export interface StaffCustomOrderRead {
  content_mode?: 'custom' | 'catalog'
  service_name?: string
  service_content?: string
  billing_unit?: 'hour' | 'order'
  unit_price_yuan?: string
  purchased_hours?: number | null
  purchased_amount_yuan?: string
  source?: 'self' | 'staff' | 'legacy'
  payment_method?: string
  paid?: boolean
  required_players?: number
  target_players?: Array<{ id: number; name: string; status: string }>
}
export function serviceName(order: any): string { return order?.content_mode === 'custom' ? String(order.service_name || '') : String(order?.package_name || '') }
export function serviceContent(order: any): string { return String((order?.content_mode === 'custom' ? order.service_content : order?.boss_note) || '') }
export function yuan(value: unknown): string { if (value === null || value === undefined || value === '') return '--'; const n = Number(value); return Number.isFinite(n) && n >= 0 ? n.toFixed(2) : '--' }
export function offlineReceiptText(order: any): string { return order?.source === 'staff' && order.payment_method === 'staff_offline' && order.paid === true ? '客服代派 · 线下已收款' : '客服代派 · 收款状态待核实' }
export function invitationStatusText(status: string): string { return ({ pending: '待接受', accepted: '已接受', declined: '已拒绝', expired: '已超时', cancelled: '已取消' } as Record<string, string>)[status] || status }
export function purchasedQuantity(order: any): string { return order?.billing_unit === 'order' ? '按单服务' : `${order?.purchased_hours ?? order?.booked_hours ?? '--'}小时` }
export function currentQuantity(order: any): string { return order?.billing_unit === 'order' ? '按单服务' : `${order?.booked_hours ?? '--'}小时` }
export function cumulativeQuantity(order: any): string { return order?.billing_unit === 'order' ? '按单服务' : `${order?.total_booked_hours ?? order?.booked_hours ?? '--'}小时` }
