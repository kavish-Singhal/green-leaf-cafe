import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import { getOrder, type OrderWithItems } from '../lib/api'
import { supabase } from '../lib/supabase'
import { formatINR } from '../lib/money'

const FLOW = ['placed', 'accepted', 'preparing', 'ready', 'completed']

/** Customer tracking page. Realtime subscription is scoped to this one order only. */
export function TrackPage() {
  const { id } = useParams()
  const [order, setOrder] = useState<OrderWithItems | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!id) return
    getOrder(id).then((o) => { if (!o) setError('Order not found or you cannot access it.'); setOrder(o) })
    const channel = supabase.channel(`order-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` }, (payload) => {
        setOrder((prev) => prev ? { ...prev, ...(payload.new as any) } : prev)
      }).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [id])

  if (error) return <div className="pt-10 text-center"><p className="text-red-600">{error}</p><Link className="underline" to="/">Back to menu</Link></div>
  if (!order) return <div className="pt-10 text-center">Loading order...</div>
  const idx = FLOW.indexOf(order.status)

  return (
    <div className="pt-6">
      <h1 className="text-2xl font-bold">Order #{order.order_number}</h1>
      <p className="text-sm text-neutral-500">{new Date(order.created_at).toLocaleString('en-IN')} · {order.table_number ? `Table ${order.table_number}` : 'Takeaway'}</p>

      <div className="bg-white border rounded-xl p-5 mt-4">
        {order.status === 'cancelled' ? (
          <div className="text-red-700 font-semibold">This order was cancelled.</div>
        ) : (
          <ol className="flex flex-col gap-3 mt-2">
            {FLOW.map((s, i) => {
              const done = i <= idx
              return <li key={s} className="flex items-center gap-3">
                <span className={`w-7 h-7 rounded-full grid place-items-center text-xs ${done ? 'bg-[#1f4429] text-white' : 'bg-neutral-200'}`}>{done ? <Check size={16} /> : i + 1}</span>
                <span className={done ? 'font-semibold capitalize' : 'text-neutral-500 capitalize'}>{s}</span>
              </li>
            })}
          </ol>
        )}
      </div>

      <div className="bg-white border rounded-xl p-5 mt-4">
        <h2 className="font-bold mb-2">Items</h2>
        {order.order_items?.map((it) => <div key={it.id} className="flex justify-between text-sm py-1"><span>{it.quantity} × {it.item_name_snapshot}</span><span>{formatINR(Math.round(Number(it.line_total_inr) * 100))}</span></div>)}
        <div className="border-t mt-2 pt-2 flex justify-between font-bold"><span>Total</span><span>{formatINR(Math.round(Number(order.total_inr) * 100))}</span></div>
        <p className="text-sm mt-3"><b>Payment:</b> {order.payment_status} · Pay {order.payment_method.replace(/_/g, ' ')} at counter</p>
        {order.note && <p className="text-sm mt-1"><b>Note:</b> {order.note}</p>}
      </div>
      <p className="text-xs text-neutral-500 mt-4">This page updates live and works after you close and reopen it.</p>
    </div>
  )
}
