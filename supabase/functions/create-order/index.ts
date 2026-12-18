import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { calcTotals, corsHeaders, getBearer, json, serviceClient } from '../_shared/server.ts'

/**
 * Creates an order using the SERVICE ROLE. The browser sends only item ids,
 * quantities, a note and the table number. All prices come from the database.
 * Online payments are not implemented: payment_status='unpaid', method='counter'.
 */
serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const token = getBearer(req)
    if (!token) return json({ error: 'Not logged in' }, 401)
    const admin = serviceClient()
    const { data: auth, error: authError } = await admin.auth.getUser(token)
    if (authError || !auth.user) return json({ error: 'Invalid session' }, 401)

    const body = await req.json()
    const lines = Array.isArray(body.items) ? body.items : []
    if (lines.length === 0 || lines.length > 50) return json({ error: 'Cart is empty or too large' }, 400)
    const note = body.note ? String(body.note).slice(0, 500) : null
    const tableNumber = body.tableNumber === null || body.tableNumber === undefined ? null : Number(body.tableNumber)
    if (tableNumber !== null && (!Number.isInteger(tableNumber) || tableNumber < 1 || tableNumber > 100)) {
      return json({ error: 'Invalid table number' }, 400)
    }
    const cleanLines = lines.map((l: any) => ({ itemId: String(l.itemId || ''), quantity: Number(l.quantity) }))
    if (cleanLines.some((l: { itemId: string; quantity: number }) => !l.itemId || !Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > 99)) {
      return json({ error: 'Invalid cart line' }, 400)
    }

    const settings = await admin.from('business_settings').select('*').eq('id', 1).single()
    if (settings.error) return json({ error: 'Business settings missing' }, 500)
    if (!settings.data.accepting_orders) return json({ error: 'The cafe is not accepting orders right now' }, 409)
    if (settings.data.online_payments_enabled) {
      return json({ error: 'Online payments are not available yet' }, 409)
    }

    // Limit active unpaid orders per customer (default 3).
    const active = await admin.from('orders').select('id', { count: 'exact', head: true })
      .eq('customer_user_id', auth.user.id).eq('payment_status', 'unpaid')
      .in('status', ['placed', 'accepted', 'preparing', 'ready'])
    const limit = 3
    if ((active.count ?? 0) >= limit) return json({ error: 'Please clear your unpaid orders first' }, 409)

    const ids = [...new Set(cleanLines.map((l: { itemId: string }) => l.itemId))]
    const menu = await admin.from('menu_items').select('id,name,price_inr,is_sold_out,is_visible')
      .in('id', ids).eq('is_sold_out', false).eq('is_visible', true)
    if (menu.error) return json({ error: 'Menu unavailable' }, 500)
    if (menu.data.length !== ids.length) return json({ error: 'An item is no longer available' }, 409)

    const totals = calcTotals(cleanLines, menu.data as any, Number(settings.data.tax_percent), Number(settings.data.service_charge_percent))
    const { data: order, error: orderError } = await admin.from('orders').insert({
      customer_user_id: auth.user.id,
      table_number: tableNumber,
      status: 'placed',
      payment_status: 'unpaid',
      payment_method: 'counter',
      subtotal_inr: totals.subtotal / 100,
      tax_inr: totals.tax / 100,
      service_charge_inr: totals.service / 100,
      total_inr: totals.total / 100,
      note,
    }).select().single()
    if (orderError) return json({ error: 'Could not create order' }, 500)

    const nameById = new Map((menu.data as any[]).map((m) => [m.id, m.name]))
    const rows = cleanLines.map((l: { itemId: string; quantity: number }) => {
      const price = Number((menu.data as any[]).find((m) => m.id === l.itemId).price_inr)
      return {
        order_id: order.id,
        menu_item_id: l.itemId,
        item_name_snapshot: nameById.get(l.itemId),
        unit_price_inr: price,
        quantity: l.quantity,
        line_total_inr: (price * l.quantity).toFixed(2),
      }
    })
    const { error: itemsError } = await admin.from('order_items').insert(rows)
    if (itemsError) {
      await admin.from('orders').delete().eq('id', order.id)
      return json({ error: 'Could not save order items' }, 500)
    }
    await admin.from('order_events').insert({ order_id: order.id, status: 'placed' })

    return json({ orderId: order.id, orderNumber: order.order_number })
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
