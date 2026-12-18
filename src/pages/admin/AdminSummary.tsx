import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { formatINR } from '../../lib/money'
import type { Order } from '../../lib/api'

function csv(rows: Order[]) {
  const keys = ['order_number', 'created_at', 'table_number', 'status', 'payment_status', 'payment_method', 'total_inr'] as const
  return [keys.join(','), ...rows.map((r) => keys.map((k) => `"${String((r as any)[k] ?? '')}"`).join(','))].join('\n')
}

export function AdminSummary() {
  const [from, setFrom] = useState(() => new Date().toISOString().slice(0, 10))
  const [rows, setRows] = useState<Order[]>([])
  useEffect(() => {
    const start = new Date(`${from}T00:00:00+05:30`).toISOString()
    supabase.from('orders').select('*').gte('created_at', start).order('created_at', { ascending: false }).then(({ data }) => setRows(data ?? []))
  }, [from])
  const active = rows.filter((r) => r.status !== 'cancelled')
  const paid = active.filter((r) => r.payment_status === 'paid')
  const sum = (list: Order[]) => list.reduce((n, r) => n + Number(r.total_inr), 0)
  return (
    <div>
      <div className="flex gap-2 mb-4">
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="border rounded-lg p-2 text-sm" />
        <button onClick={() => { const b = new Blob([csv(rows)], { type: 'text/csv' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `sales-${from}.csv`; a.click() }} className="text-sm border rounded-lg px-3">Export CSV</button>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        {[
          ['Orders', active.length], ['Sales', formatINR(Math.round(sum(active) * 100))],
          ['Paid', formatINR(Math.round(sum(paid) * 100))], ['Unpaid', formatINR(Math.round(sum(active.filter((r) => r.payment_status === 'unpaid')) * 100))],
          ['Cash at counter', formatINR(Math.round(sum(paid.filter((r) => r.payment_method === 'cash_at_counter')) * 100))],
          ['UPI at counter', formatINR(Math.round(sum(paid.filter((r) => r.payment_method === 'upi_at_counter')) * 100))],
          ['Cancelled', rows.filter((r) => r.status === 'cancelled').length],
        ].map(([label, value]) => <div key={String(label)} className="bg-white border rounded-xl p-3"><div className="text-neutral-500 text-xs">{label}</div><div className="font-bold text-lg">{value}</div></div>)}
      </div>
    </div>
  )
}
