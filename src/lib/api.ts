import { supabase, supabaseConfigured } from './supabase'
import { businessSettingsSeed, menuSeed } from '../data/seed'

export type BusinessSettings = {
  id: number
  name: string
  logo_url: string | null
  tagline: string | null
  address: string | null
  phone: string | null
  opening_hours: Record<string, string> | null
  maps_link: string
  latitude: number
  longitude: number
  cuisine: string | null
  tax_percent: number
  service_charge_percent: number
  accepting_orders: boolean
  online_payments_enabled: boolean
}

export type MenuItem = {
  id: string
  category_id: string
  name: string
  description: string | null
  price_inr: number
  photo_url: string | null
  is_veg: boolean | null
  is_sold_out: boolean
  is_visible: boolean
  sort_order: number
}
export type MenuCategory = { id: string; name: string; sort_order: number; is_visible: boolean }
export type MenuData = { categories: MenuCategory[]; items: MenuItem[] }

export async function getSettings(): Promise<BusinessSettings | null> {
  if (!supabaseConfigured) {
    // Offline demo preview: show the seed settings without a backend.
    return { ...businessSettingsSeed, logo_url: null } as BusinessSettings
  }
  const { data } = await supabase.from('business_settings').select('*').eq('id', 1).maybeSingle()
  return data as BusinessSettings | null
}

export async function getMenu(): Promise<MenuData> {
  if (!supabaseConfigured) {
    const categories: MenuCategory[] = menuSeed.map((c) => ({ id: `demo-cat-${c.sort_order}`, name: c.name, sort_order: c.sort_order, is_visible: true }))
    const items: MenuItem[] = menuSeed.flatMap((c) => c.items.map((it, i) => ({
      id: `demo-${c.sort_order}-${i}`, category_id: `demo-cat-${c.sort_order}`, name: it.name,
      description: it.description ?? null, price_inr: it.price, photo_url: null,
      is_veg: it.is_veg ?? null, is_sold_out: false, is_visible: it.price > 0, sort_order: i + 1,
    })))
    return { categories, items }
  }
  const [cats, items] = await Promise.all([
    supabase.from('menu_categories').select('*').eq('is_visible', true).order('sort_order'),
    supabase.from('menu_items').select('*').eq('is_visible', true).eq('is_sold_out', false).order('sort_order'),
  ])
  return { categories: (cats.data ?? []) as MenuCategory[], items: (items.data ?? []) as MenuItem[] }
}

export type MenuSyncConfig = {
  id: number
  published_csv_url: string | null
  hide_missing: boolean
  last_synced_at: string | null
  last_status: string | null
  last_message: string | null
  last_counts: Record<string, number> | null
}

export type MenuSyncResult = {
  ok: true
  source: string
  hideMissing: boolean
  counts: { categories_created: number; inserted: number; updated: number; hidden: number; seen: number }
  warnings: string[]
  warningCount: number
  message: string
}

/** Google Sheet sync settings. Owner-only via RLS; null when Supabase is not configured. */
export async function getMenuSyncConfig(): Promise<MenuSyncConfig | null> {
  if (!supabaseConfigured) return null
  const { data } = await supabase.from('menu_sync_config').select('*').eq('id', 1).maybeSingle()
  return (data as MenuSyncConfig | null) ?? null
}

export async function saveMenuSyncConfig(patch: { published_csv_url?: string | null; hide_missing?: boolean }): Promise<void> {
  const { error } = await supabase.from('menu_sync_config').update(patch).eq('id', 1)
  if (error) throw new Error(error.message)
}

/** Runs the sync-menu Edge Function. Owner session required. */
export async function runMenuSync(mode?: 'merge' | 'replace'): Promise<MenuSyncResult> {
  return ownerCall('sync-menu', mode ? { mode } : {}) as Promise<MenuSyncResult>
}

export type CustomerProfile = { user_id: string; full_name: string; mobile: string; email: string | null }
export type Order = {
  id: string
  order_number: number
  customer_user_id: string
  table_number: number | null
  status: string
  payment_status: string
  payment_method: string
  subtotal_inr: number
  tax_inr: number
  service_charge_inr: number
  total_inr: number
  note: string | null
  created_at: string
}
export type OrderItem = { id: string; order_id: string; item_name_snapshot: string; unit_price_inr: number; quantity: number; line_total_inr: number }
export type OrderWithItems = Order & { order_items: OrderItem[]; customer_profiles?: Pick<CustomerProfile, 'full_name' | 'mobile'> | null }

export async function getMyOrders(): Promise<OrderWithItems[]> {
  const { data } = await supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false })
  return (data ?? []) as OrderWithItems[]
}

export async function getOrder(id: string): Promise<OrderWithItems | null> {
  const { data } = await supabase.from('orders').select('*, order_items(*)').eq('id', id).maybeSingle()
  return data as OrderWithItems | null
}

async function callFunction(name: string, body: Record<string, unknown>): Promise<any> {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) throw new Error(error.message)
  if (data?.error) throw new Error(data.error)
  return data
}

export async function lookupCustomer(mobile: string): Promise<{ exists: boolean; name: string | null }> {
  return callFunction('customer-auth', { mobile, action: 'lookup' })
}

export async function customerAuth(input: { mobile: string; name?: string; email?: string; consent?: boolean }) {
  const data = await callFunction('customer-auth', input)
  if (data.session) await supabase.auth.setSession(data.session)
  return data as { isNew: boolean; user: { id: string; name: string; mobile: string; email: string | null } }
}

export async function createOrder(input: { items: { itemId: string; quantity: number }[]; note: string | null; tableNumber: number | null }): Promise<{ orderId: string; orderNumber: number }> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Please log in first')
  const { data, error } = await supabase.functions.invoke('create-order', {
    body: input,
    headers: { Authorization: `Bearer ${session.access_token}` },
  })
  if (error) throw new Error(error.message)
  if (data?.error) throw new Error(data.error)
  return data as { orderId: string; orderNumber: number }
}

export async function ownerCall(name: string, body: Record<string, unknown>): Promise<any> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Please log in first')
  const { data, error } = await supabase.functions.invoke(name, {
    body,
    headers: { Authorization: `Bearer ${session.access_token}` },
  })
  if (error) throw new Error(error.message)
  if (data?.error) throw new Error(data.error)
  return data
}

/** Placeholder for the later payment stage. No gateway is used today. */
export interface PaymentProvider {
  readonly id: 'counter' | 'online'
  createPayment(orderId: string, amountPaise: number): Promise<{ status: string }>
}
export const counterPaymentProvider: PaymentProvider = {
  id: 'counter',
  async createPayment() {
    return { status: 'pay_at_counter' }
  },
}
