import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getMyOrders, type OrderWithItems } from '../lib/api'
import { useAuth } from '../lib/useAuth'
import { formatINR } from '../lib/money'

/** Logged-in customer sees only their own orders (enforced by RLS). */
export function OrdersPage() {
  const { session } = useAuth()
  const [orders, setOrders] = useState<OrderWithItems[]>([])
  useEffect(() => { if (session) getMyOrders().then(setOrders) }, [session])
  if (!session) return <div className="pt-10 text-center"><p>Please <Link className="underline" to="/checkout">log in</Link> to see your orders.</p></div>
  return (
    <div className="pt-6">
      <h1 className="text-2xl font-bold mb-4">My orders</h1>
      {orders.length === 0 && <p className="text-sm text-neutral-500">No orders yet.</p>}
      <div className="space-y-3">
        {orders.map((o) => <Link key={o.id} to={`/track/${o.id}`} className="block bg-white border rounded-xl p-4">
          <div className="flex justify-between"><span className="font-semibold">Order #{o.order_number}</span><span className="text-sm capitalize">{o.status}</span></div>
          <div className="text-xs text-neutral-500 mt-1">{new Date(o.created_at).toLocaleString('en-IN')} · {o.table_number ? `Table ${o.table_number}` : 'Takeaway'} · {o.payment_status}</div>
          <div className="font-bold mt-2">{formatINR(Math.round(Number(o.total_inr) * 100))}</div>
        </Link>)}
      </div>
    </div>
  )
}
