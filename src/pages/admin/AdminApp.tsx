import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/useAuth'
import { AdminOrders } from './AdminOrders'
import { AdminMenu } from './AdminMenu'
import { AdminQR } from './AdminQR'
import { AdminCustomers } from './AdminCustomers'
import { AdminSummary } from './AdminSummary'
import { AdminSettings } from './AdminSettings'

const TABS = [
  ['orders', 'Live orders'], ['menu', 'Menu'], ['summary', 'Summary'],
  ['customers', 'Customers'], ['qr', 'Tables / QR'], ['settings', 'Settings'],
] as const
type Tab = typeof TABS[number][0]

/** Owner-only area. The owners table is checked with RLS; no staff roles exist. */
export function AdminApp() {
  const { session, loading } = useAuth()
  const [isOwner, setIsOwner] = useState<boolean | null>(null)
  const [tab, setTab] = useState<Tab>('orders')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    if (!session) { setIsOwner(null); return }
    supabase.from('owners').select('user_id').eq('user_id', session.user.id).maybeSingle()
      .then(({ data }) => setIsOwner(Boolean(data)))
  }, [session])

  async function login(e: React.FormEvent) {
    e.preventDefault(); setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setError(error.message)
  }

  if (loading) return <div className="pt-10 text-center">Loading...</div>
  if (!session) return (
    <div className="max-w-sm mx-auto pt-8">
      <h1 className="text-2xl font-bold mb-4">Owner login</h1>
      <form onSubmit={login} className="bg-white border rounded-xl p-5 space-y-3">
        <input required type="email" placeholder="Owner email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full border rounded-lg p-3" />
        <input required type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full border rounded-lg p-3" />
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button className="w-full bg-[#1f4429] text-white rounded-lg py-3 font-semibold">Log in</button>
      </form>
    </div>
  )
  if (isOwner === false) return <div className="pt-10 text-center"><p className="text-red-600">This account is not the owner account.</p><button className="underline" onClick={async () => { await supabase.auth.signOut(); navigate('/') }}>Log out</button></div>
  if (isOwner === null) return <div className="pt-10 text-center">Checking owner access...</div>

  return (
    <div className="pt-5">
      <div className="flex justify-between items-center mb-3">
        <h1 className="text-xl font-bold">Owner panel</h1>
        <button className="text-sm underline" onClick={async () => { await supabase.auth.signOut(); navigate('/') }}>Log out</button>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
        {TABS.map(([key, label]) => <button key={key} onClick={() => setTab(key)} className={`whitespace-nowrap text-sm rounded-full px-3 py-1.5 ${tab === key ? 'bg-[#1f4429] text-white' : 'bg-white border'}`}>{label}</button>)}
      </div>
      {tab === 'orders' && <AdminOrders />}
      {tab === 'menu' && <AdminMenu />}
      {tab === 'summary' && <AdminSummary />}
      {tab === 'customers' && <AdminCustomers />}
      {tab === 'qr' && <AdminQR />}
      {tab === 'settings' && <AdminSettings />}
    </div>
  )
}
