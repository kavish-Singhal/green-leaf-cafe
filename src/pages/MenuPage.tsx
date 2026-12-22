import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Minus, Search, Leaf, X, ChevronRight } from 'lucide-react'
import { getMenu, getSettings, type MenuItem, type BusinessSettings } from '../lib/api'
import { supabase, supabaseConfigured } from '../lib/supabase'
import { useCart } from '../lib/cart'
import { formatINR } from '../lib/money'
import { DishSheet } from '../components/DishSheet'

/** Public menu: no login required. Sticky category nav + search + veg marker. */
export function MenuPage() {
  const [menu, setMenu] = useState<{ categories: { id: string; name: string }[]; items: MenuItem[] }>({ categories: [], items: [] })
  const [settings, setSettings] = useState<BusinessSettings | null>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState('')
  const [showCart, setShowCart] = useState(new URLSearchParams(location.search).get('cart') === '1')
  const [detailId, setDetailId] = useState<string | null>(null)
  const closeDetail = useCallback(() => setDetailId(null), [])
  const cart = useCart()
  const refs = useRef<Record<string, HTMLElement | null>>({})

  useEffect(() => {
    getMenu().then(setMenu)
    getSettings().then(setSettings)
    if (!supabaseConfigured) return
    // Owner menu edits appear immediately. RLS keeps this read-only for customers.
    const ch = supabase.channel('public-menu')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_items' }, () => getMenu().then(setMenu))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_categories' }, () => getMenu().then(setMenu))
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase()
    return menu.categories.map((c) => ({
      ...c,
      items: menu.items.filter((i) => i.category_id === c.id && (!q || i.name.toLowerCase().includes(q) || (i.description || '').toLowerCase().includes(q))),
    })).filter((c) => c.items.length > 0)
  }, [menu, query])

  useEffect(() => {
    if (!active && grouped[0]) setActive(grouped[0].id)
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      if (visible[0]) setActive(visible[0].target.id.replace('cat-', ''))
    }, { rootMargin: '-120px 0px -60% 0px' })
    grouped.forEach((c) => { const el = refs.current[c.id]; if (el) observer.observe(el) })
    return () => observer.disconnect()
  }, [grouped, active])

  const total = cart.lines.reduce((n, l) => n + l.price * l.quantity, 0)

  // Keep the popup in sync with live menu updates; close it if the dish disappears.
  const detailCategory = detailId ? grouped.find((c) => c.items.some((i) => i.id === detailId)) : undefined
  const detailItem = detailCategory?.items.find((i) => i.id === detailId) ?? null

  return (
    <div className="pt-4">
      {/* Hero */}
      <section className="rounded-2xl overflow-hidden bg-[#1f4429] text-white p-5 mb-4 relative">
        <img src="/reference/unnamed-2.jpg" alt="Green Leaf Cafe" className="absolute inset-0 w-full h-full object-cover opacity-20" loading="lazy" />
        <div className="relative">
          <div className="text-xs uppercase tracking-widest text-[#d8b26a]">Kota · Rajasthan</div>
          <h1 className="text-2xl font-bold mt-1">{settings?.name ?? 'GREEN LEAF CAFE AND RESTAURANT'}</h1>
          <p className="text-sm mt-1 opacity-90">{settings?.tagline || settings?.cuisine || 'Fresh food, warm welcome'}</p>
          <div className="text-xs mt-3 opacity-80">11:30 AM – 9:30 PM · Pay at counter</div>
        </div>
      </section>

      {/* Contact / About */}
      <details className="bg-white border border-[#e6ddc9] rounded-xl p-4 mb-4">
        <summary className="font-semibold cursor-pointer flex items-center gap-2"><Leaf size={16} className="text-[#2f6b3f]" /> About & contact</summary>
        <div className="text-sm mt-3 space-y-2">
          <div>{settings?.address || 'Address: TO CONFIRM'}</div>
          <div>Phone: <a className="underline" href={`tel:${(settings?.phone || '').replace(/\s/g, '')}`}>{settings?.phone || 'TO CONFIRM'}</a></div>
          <div>Hours: {settings?.opening_hours ? Object.values(settings.opening_hours)[0] : 'TO CONFIRM'} (all days)</div>
          <a className="inline-block mt-1 underline text-[#2f6b3f]" href="https://www.google.com/maps/dir/?api=1&destination=25.2004759,75.8278613" target="_blank" rel="noreferrer">Get directions</a>
        </div>
      </details>

      {!settings?.accepting_orders && <div className="bg-amber-100 border border-amber-300 rounded p-3 mb-4 text-sm">The cafe is not accepting orders right now. You can still browse the menu.</div>}

      <label className="flex items-center gap-2 bg-white border rounded-xl px-3 py-2 mb-4">
        <Search size={18} className="text-neutral-400" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search dishes..." className="flex-1 outline-none" />
        {query && <button onClick={() => setQuery('')} aria-label="Clear"><X size={16} /></button>}
      </label>

      {/* Sticky categories */}
      <div className="sticky-nav -mx-4 px-4 py-2 flex gap-2 overflow-x-auto no-scrollbar border-b border-[#e6ddc9] mb-4">
        {grouped.map((c) => (
          <button key={c.id} onClick={() => { setActive(c.id); refs.current[c.id]?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium ${active === c.id ? 'bg-[#1f4429] text-white' : 'bg-white border border-[#d8cdb4]'}`}>
            {c.name}
          </button>
        ))}
      </div>

      {grouped.map((c) => (
        <section key={c.id} id={`cat-${c.id}`} ref={(el) => { refs.current[c.id] = el }} className="scroll-mt-32 mb-7">
          <h2 className="text-lg font-bold mb-3">{c.name}</h2>
          <div className="space-y-2">
            {c.items.map((i) => {
              const qty = cart.lines.find((l) => l.itemId === i.id)?.quantity ?? 0
              return (
                <article key={i.id} className="bg-white rounded-xl p-3 flex gap-3 border border-[#e8e0cc]">
                  <button
                    type="button"
                    onClick={() => setDetailId(i.id)}
                    aria-label={`View details for ${i.name}`}
                    className="w-20 h-20 shrink-0 rounded-lg overflow-hidden img-ph"
                  >
                    {i.photo_url ? <img src={i.photo_url} alt={i.name} loading="lazy" className="w-full h-full object-cover" /> : <Leaf size={26} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => setDetailId(i.id)} className="block w-full text-left">
                      <div className="flex items-start gap-2">
                        <h3 className="font-semibold leading-tight">{i.name}</h3>
                        {i.is_veg === true && <span title="Vegetarian" className="mt-0.5 w-3 h-3 border-2 border-green-700 grid place-items-center shrink-0"><span className="w-1.5 h-1.5 bg-green-700 rounded-full" /></span>}
                        {i.is_veg === false && <span title="Non-vegetarian" className="mt-0.5 w-3 h-3 border-2 border-red-700 grid place-items-center shrink-0"><span className="w-1.5 h-1.5 bg-red-700 rounded-full" /></span>}
                      </div>
                      <p className="text-xs text-neutral-500 mt-0.5 line-clamp-2">{i.description?.trim() || settings?.cuisine || 'Freshly prepared'}</p>
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#2f6b3f] mt-1">
                        {i.photo_url || i.description?.trim() ? 'View photo & details' : 'Details'} <ChevronRight size={12} />
                      </span>
                    </button>
                    <div className="flex items-center justify-between mt-2">
                      <span className="font-bold text-[#1f4429]">{formatINR(Math.round(i.price_inr * 100))}</span>
                      {qty === 0 ? (
                        <button onClick={() => cart.add({ itemId: i.id, name: i.name, price: Number(i.price_inr) })} className="bg-[#1f4429] text-white rounded-lg px-3 py-1.5 flex items-center gap-1 text-sm"><Plus size={14} /> Add</button>
                      ) : (
                        <div className="flex items-center gap-2 bg-[#eef3e9] rounded-lg px-2 py-1">
                          <button onClick={() => cart.dec(i.id)} aria-label={`Remove one ${i.name}`}><Minus size={16} /></button>
                          <span className="font-semibold text-sm w-4 text-center">{qty}</span>
                          <button onClick={() => cart.inc(i.id)} aria-label={`Add one ${i.name}`}><Plus size={16} /></button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      ))}

      {/* Floating cart bar */}
      {total > 0 && !showCart && (
        <button onClick={() => setShowCart(true)} className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-[#1f4429] text-white rounded-full px-6 py-3 shadow-lg flex items-center gap-3 z-40 w-[92%] max-w-sm justify-between">
          <span className="text-sm">View cart · {cart.lines.reduce((n, l) => n + l.quantity, 0)} items</span>
          <span className="font-bold">{formatINR(Math.round(total * 100))}</span>
        </button>
      )}

      {/* Dish details popup */}
      {detailItem && detailCategory && (
        <DishSheet item={detailItem} categoryName={detailCategory.name} onClose={closeDetail} />
      )}

      {/* Cart sheet */}
      {showCart && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end" onClick={() => setShowCart(false)}>
          <div className="bg-white w-full max-w-3xl mx-auto rounded-t-2xl p-5 max-h-[80vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4"><h2 className="text-lg font-bold">Your cart</h2><button onClick={() => setShowCart(false)}><X /></button></div>
            {cart.lines.length === 0 && <p className="text-sm text-neutral-500">Your cart is empty.</p>}
            {cart.lines.map((l) => (
              <div key={l.itemId} className="flex justify-between items-center py-2 border-b text-sm">
                <span className="flex-1">{l.name}<span className="text-neutral-500"> × {l.quantity}</span></span>
                <span className="font-semibold mr-3">{formatINR(Math.round(l.price * l.quantity * 100))}</span>
                <button onClick={() => cart.remove(l.itemId)} className="text-red-600 text-xs">Remove</button>
              </div>
            ))}
            <textarea value={cart.note} onChange={(e) => cart.setNote(e.target.value)} placeholder="Optional note for the kitchen" className="w-full border rounded-lg p-2 text-sm mt-4" rows={2} />
            <div className="flex justify-between font-bold text-lg mt-4"><span>Total</span><span>{formatINR(Math.round(total * 100))}</span></div>
            {total > 0 && <Link to="/checkout" onClick={() => setShowCart(false)} className="block text-center bg-[#1f4429] text-white rounded-xl py-3 mt-4 font-semibold">Go to checkout</Link>}
          </div>
        </div>
      )}
    </div>
  )
}
