import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { formatINR } from '../../lib/money'
import type { OrderWithItems } from '../../lib/api'

const NEXT: Record<string, string> = { placed: 'accepted', accepted: 'preparing', preparing: 'ready', ready: 'completed' }
const STATUSES = ['placed', 'accepted', 'preparing', 'ready', 'completed', 'cancelled']

/** Live board: one Realtime subscription for the owner, with a sound alert. */
export function AdminOrders() {
  const [orders, setOrders] = useState<OrderWithItems[]>([])
  const [filter, setFilter] = useState('today')
  const audio = useRef<HTMLAudioElement | null>(null)

  const load = useCallback(async () => {
    let q = supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(200)
    if (filter === 'today') {
      const start = new Date(); start.setHours(0, 0, 0, 0)
      q = q.gte('created_at', start.toISOString())
    }
    const { data } = await q
    const rows = (data ?? []) as OrderWithItems[]
    // Orders link to Auth users, not customer_profiles, so join in the browser.
    const ids = [...new Set(rows.map((o) => o.customer_user_id))]
    const profiles: Record<string, { full_name: string; mobile: string }> = {}
    if (ids.length > 0) {
      const { data: p } = await supabase.from('customer_profiles').select('user_id, full_name, mobile').in('user_id', ids)
      for (const row of p ?? []) profiles[row.user_id] = { full_name: row.full_name, mobile: row.mobile }
    }
    setOrders(rows.map((o) => ({ ...o, customer_profiles: profiles[o.customer_user_id] ?? null })))
  }, [filter])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    const ch = supabase.channel('owner-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (p) => {
        if (p.eventType === 'INSERT') {
          audio.current?.play().catch(() => {})
          load()
        } else {
          setOrders((prev) => prev.map((o) => o.id === (p.new as any).id ? { ...o, ...(p.new as any) } : o))
        }
      }).subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [load])

  async function update(id: string, patch: Record<string, unknown>) {
    const { error } = await supabase.from('orders').update(patch).eq('id', id)
    if (error) alert(error.message)
    else load()
  }

  return (
    <div>
      <audio ref={audio} preload="auto" src="data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmMcBzSG0/LNeSsFJHfH8N2QQAoUXrLn66hVFApGn+DyvmMcBzSG0/LNeSsFJHfH8N2QQAoUXrLn66hVFApGn+DyvmMcBzSG0/LNeSsFJHfH8N2QQAoUXrLn66hVFA" />
      <div className="flex gap-2 mb-3 text-sm">
        <button onClick={() => setFilter('today')} className={`rounded-full px-3 py-1 ${filter === 'today' ? 'bg-[#1f4429] text-white' : 'bg-white border'}`}>Today</button>
        <button onClick={() => setFilter('all')} className={`rounded-full px-3 py-1 ${filter === 'all' ? 'bg-[#1f4429] text-white' : 'bg-white border'}`}>All</button>
      </div>
      {orders.length === 0 && <p className="text-sm text-neutral-500">No orders.</p>}
      <div className="space-y-3">
        {orders.map((o) => <article key={o.id} className="bg-white border rounded-xl p-4">
          <div className="flex justify-between items-start">
            <div><b>Order #{o.order_number}</b><span className="ml-2 text-xs bg-amber-100 px-2 py-0.5 rounded capitalize">{o.status}</span></div>
            <div className="text-right"><b>{formatINR(Math.round(Number(o.total_inr) * 100))}</b><div className="text-xs capitalize">{o.payment_status} · {o.payment_method.replace(/_/g, ' ')}</div></div>
          </div>
          <div className="text-xs text-neutral-500 mt-1">{o.table_number ? `Table ${o.table_number}` : 'Takeaway'} · {o.customer_profiles?.full_name || 'Customer'} · {o.customer_profiles?.mobile || ''}</div>
          <ul className="text-sm mt-2 space-y-0.5">{o.order_items?.map((i) => <li key={i.id}>{i.quantity} × {i.item_name_snapshot}</li>)}</ul>
          {o.note && <p className="text-sm mt-2"><b>Note:</b> {o.note}</p>}
          <div className="flex flex-wrap gap-2 mt-3">
            {NEXT[o.status] && <button onClick={() => update(o.id, { status: NEXT[o.status] })} className="bg-[#1f4429] text-white text-xs rounded-lg px-3 py-2">→ {NEXT[o.status]}</button>}
            <select value="" onChange={(e) => e.target.value && update(o.id, { status: e.target.value })} className="text-xs border rounded-lg px-2 py-2">
              <option value="">Set status</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            {o.payment_status === 'unpaid' && <>
              <button onClick={() => update(o.id, { payment_status: 'paid', payment_method: 'cash_at_counter', paid_at: new Date().toISOString() })} className="bg-green-700 text-white text-xs rounded-lg px-3 py-2">Mark paid · Cash</button>
              <button onClick={() => update(o.id, { payment_status: 'paid', payment_method: 'upi_at_counter', paid_at: new Date().toISOString() })} className="bg-blue-700 text-white text-xs rounded-lg px-3 py-2">Mark paid · UPI</button>
            </>}
            {o.status !== 'cancelled' && <button onClick={() => { if (confirm('Cancel this order?')) update(o.id, { status: 'cancelled' }) }} className="text-red-600 text-xs border rounded-lg px-3 py-2">Cancel</button>}
          </div>
        </article>)}
      </div>
    </div>
  )
}
