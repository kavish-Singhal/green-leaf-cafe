import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/useAuth'
import { useCart } from '../lib/cart'
import { createOrder, customerAuth, lookupCustomer } from '../lib/api'
import { formatINR } from '../lib/money'
import { normalizeMobile } from '../lib/validation'

/**
 * Login happens HERE only. The menu is public and the cart is already saved.
 * Passwordless, phone-first flow:
 * - New number: name + mobile (+ optional email), no password.
 * - Known number: only the phone number is asked, the profile is fetched.
 */
export function CheckoutPage() {
  const { session } = useAuth()
  const cart = useCart()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [mobile, setMobile] = useState('')
  const [step, setStep] = useState<'phone' | 'known' | 'new'>('phone')
  const [knownName, setKnownName] = useState('')
  const [form, setForm] = useState({ name: '', email: '', consent: false })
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

  async function checkMobile(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      if (!normalizeMobile(mobile)) throw new Error('Enter a valid 10-digit mobile number')
      const res = await lookupCustomer(mobile)
      if (res.exists) { setKnownName(res.name ?? ''); setStep('known') } else { setStep('new') }
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }

  async function continueKnown() {
    setBusy(true); setError('')
    try { await customerAuth({ mobile }) } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }

  async function createAccount(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      await customerAuth({ mobile, name: form.name, email: form.email || undefined, consent: form.consent })
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }

  if (!session) return (
    <div className="max-w-md mx-auto pt-6">
      <h1 className="text-2xl font-bold mb-1">Confirm your order</h1>
      <p className="text-sm text-neutral-600 mb-4">Your cart is saved. Enter your mobile number to continue.</p>
      <div className="bg-white border rounded-xl p-5">
        {step === 'phone' && (
          <form onSubmit={checkMobile} className="space-y-3">
            <input required inputMode="numeric" autoComplete="tel" placeholder="Mobile number" value={mobile}
              onChange={(e) => setMobile(e.target.value)} className="w-full border rounded-lg p-3" />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button disabled={busy} className="w-full bg-[#1f4429] text-white rounded-lg py-3 font-semibold disabled:opacity-50">
              {busy ? 'Checking...' : 'Continue'}
            </button>
          </form>
        )}

        {step === 'known' && (
          <div className="space-y-3">
            <p className="text-sm">Welcome back{knownName ? `, ${knownName}` : ''}!</p>
            <p className="text-xs text-neutral-500">Mobile: {mobile}</p>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button onClick={continueKnown} disabled={busy} className="w-full bg-[#1f4429] text-white rounded-lg py-3 font-semibold disabled:opacity-50">
              {busy ? 'Please wait...' : 'Continue'}
            </button>
            <button onClick={() => { setStep('phone'); setError('') }} className="w-full text-sm underline">Use a different number</button>
          </div>
        )}

        {step === 'new' && (
          <form onSubmit={createAccount} className="space-y-3">
            <p className="text-sm font-medium">New here? Just your name and number.</p>
            <p className="text-xs text-neutral-500">Mobile: {mobile}</p>
            <input required minLength={2} maxLength={80} autoComplete="name" placeholder="Your name" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full border rounded-lg p-3" />
            <input type="email" autoComplete="email" placeholder="Email (optional)" value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full border rounded-lg p-3" />
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" required checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} className="mt-0.5" />
              <span>I agree to the <Link to="/privacy" className="underline" target="_blank">Privacy Notice</Link>. I understand my phone number is not verified and identifies my account.</span>
            </label>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button disabled={busy} className="w-full bg-[#1f4429] text-white rounded-lg py-3 font-semibold disabled:opacity-50">
              {busy ? 'Please wait...' : 'Create account & continue'}
            </button>
            <button type="button" onClick={() => { setStep('phone'); setError('') }} className="w-full text-sm underline">Back</button>
          </form>
        )}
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
