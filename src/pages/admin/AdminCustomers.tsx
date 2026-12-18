import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { ownerCall } from '../../lib/api'

type Row = { user_id: string; full_name: string; mobile: string; email: string | null; order_count?: number; last_order?: string }
function toCSV(rows: Row[]) {
  const keys = ['full_name', 'mobile', 'email', 'order_count', 'last_order'] as const
  return [keys.join(','), ...rows.map((r) => keys.map((k) => `"${String((r as any)[k] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n')
}

export function AdminCustomers() {
  const [rows, setRows] = useState<Row[]>([])
  const [q, setQ] = useState('')
  const [error, setError] = useState('')
  async function load() {
    const { data } = await supabase.from('customer_profiles').select('user_id,full_name,mobile,email').order('full_name')
    setRows((data ?? []) as Row[])
  }
  useEffect(() => { load() }, [])
  const filtered = rows.filter((r) => `${r.full_name} ${r.mobile} ${r.email || ''}`.toLowerCase().includes(q.toLowerCase()))

  return (
    <div>
      {error && <p className="text-red-600 text-sm mb-2">{error}</p>}
      <div className="flex gap-2 mb-4">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name / mobile / email" className="border rounded-lg p-2 flex-1 text-sm" />
        <button onClick={() => { const blob = new Blob([toCSV(filtered)], { type: 'text/csv' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'customers.csv'; a.click() }} className="text-sm border rounded-lg px-3">Export CSV</button>
      </div>
      {filtered.map((r) => <div key={r.user_id} className="bg-white border rounded-lg p-3 text-sm mb-2">
        <b>{r.full_name}</b> · {r.mobile} {r.email && `· ${r.email}`}
        <div className="flex gap-3 mt-2 text-xs">
          <button className="underline" onClick={async () => {
            const p = prompt('New password (min 6 chars)?')
            if (!p) return
            try { await ownerCall('owner-reset-customer-password', { userId: r.user_id, newPassword: p }); alert('Password reset') } catch (e) { setError((e as Error).message) }
          }}>Reset password</button>
          <button className="text-red-600" onClick={async () => {
            if (!confirm(`Delete all data for ${r.full_name}?`)) return
            try { await ownerCall('delete-customer-data', { userId: r.user_id }); load() } catch (e) { setError((e as Error).message) }
          }}>Delete data</button>
        </div>
      </div>)}
    </div>
  )
}
