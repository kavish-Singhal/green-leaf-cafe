import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/useAuth'
import { useCart } from '../lib/cart'
import { createOrder, loginCustomer, registerCustomer } from '../lib/api'
import { formatINR } from '../lib/money'

/** Login happens HERE only. The menu is public and the cart is already saved. */
export function CheckoutPage() {
  const { session } = useAuth()
  const cart = useCart()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', mobile: '', password: '', email: '', consent: false })
  const total = cart.lines.reduce((n, l) => n + l.price * l.quantity, 0)

  async function placeOrder() {
    setBusy(true); setError('')
    try {
      const res = await createOrder({
        items: cart.lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity })),
        note: cart.note || null,
        tableNumber: cart.tableNumber,
      })
      cart.clear()
      navigate(`/track/${res.orderId}`)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  async function submitAuth(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      if (mode === 'register') await registerCustomer(form)
      else await loginCustomer(form.mobile, form.password)
      // Session set; the same cart remains in localStorage. User confirms next.
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }

  if (!session) return (
    <div className="max-w-md mx-auto pt-6">
      <h1 className="text-2xl font-bold mb-1">Confirm your order</h1>
      <p className="text-sm text-neutral-600 mb-4">Your cart is saved. Log in or create an account to place it.</p>
      <div className="bg-white border rounded-xl p-5">
        <div className="flex gap-2 mb-4">
          <button onClick={() => setMode('login')} className={`flex-1 py-2 rounded-lg text-sm ${mode === 'login' ? 'bg-[#1f4429] text-white' : 'bg-neutral-100'}`}>Log in</button>
          <button onClick={() => setMode('register')} className={`flex-1 py-2 rounded-lg text-sm ${mode === 'register' ? 'bg-[#1f4429] text-white' : 'bg-neutral-100'}`}>Register</button>
        </div>
        <form onSubmit={submitAuth} className="space-y-3">
          {mode === 'register' && <input required minLength={2} placeholder="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full border rounded-lg p-3" />}
          <input required inputMode="numeric" placeholder="Mobile number" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="w-full border rounded-lg p-3" />
          <input required type="password" minLength={6} placeholder="Password (min 6 characters)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full border rounded-lg p-3" />
          {mode === 'register' && <>
            <input type="email" placeholder="Email (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full border rounded-lg p-3" />
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" required checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} className="mt-0.5" />
              <span>I agree to the <Link to="/privacy" className="underline" target="_blank">Privacy Notice</Link>. I understand my phone number is not verified and my password can be reset by the café owner on request.</span>
            </label>
          </>}
          {mode === 'login' && <p className="text-xs text-neutral-500">Forgot your password? Ask the owner to reset it.</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button disabled={busy} className="w-full bg-[#1f4429] text-white rounded-lg py-3 font-semibold disabled:opacity-50">{busy ? 'Please wait...' : mode === 'login' ? 'Log in & continue' : 'Create account & continue'}</button>
        </form>
      </div>
    </div>
  )

  return (
    <div className="max-w-md mx-auto pt-6">
      <h1 className="text-2xl font-bold mb-3">Confirm & place order</h1>
      <div className="bg-white border rounded-xl p-5">
        {cart.lines.map((l) => <div key={l.itemId} className="flex justify-between text-sm py-1"><span>{l.name} × {l.quantity}</span><span>{formatINR(Math.round(l.price * l.quantity * 100))}</span></div>)}
        <div className="border-t mt-3 pt-3 flex justify-between font-bold text-lg"><span>Total</span><span>{formatINR(Math.round(total * 100))}</span></div>
        {cart.note && <p className="text-sm mt-2"><b>Note:</b> {cart.note}</p>}
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm mt-4">
          <b>Payment at counter.</b> Nothing is charged online. Please pay at the café when your order is ready.
        </div>
        {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
        <button onClick={placeOrder} disabled={busy || cart.lines.length === 0} className="w-full bg-[#1f4429] text-white rounded-lg py-3 mt-4 font-semibold disabled:opacity-50">{busy ? 'Placing...' : 'Place order'}</button>
      </div>
    </div>
  )
}
