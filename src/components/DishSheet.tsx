import { useEffect } from 'react'
import { Leaf, Minus, Plus, X } from 'lucide-react'
import type { MenuItem } from '../lib/api'
import { useCart } from '../lib/cart'
import { formatINR } from '../lib/money'

/**
 * Dish details popup: big photo, full description, price and add-to-cart.
 * Slides up from the bottom on phones, centred dialog on wider screens.
 */
export function DishSheet({ item, categoryName, onClose }: { item: MenuItem; categoryName: string; onClose: () => void }) {
  const cart = useCart()
  const qty = cart.lines.find((l) => l.itemId === item.id)?.quantity ?? 0

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  const description = (item.description || '').trim()

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
    >
      <div
        className="bg-[#fbf7ee] w-full sm:max-w-lg max-h-[90vh] overflow-auto rounded-t-2xl sm:rounded-2xl shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Dish photo */}
        <div className="relative h-52 sm:h-60 bg-[#e6dcc4]">
          {item.photo_url ? (
            <img src={item.photo_url} alt={item.name} className="w-full h-full object-cover" />
          ) : (
            <div className="img-ph w-full h-full"><Leaf size={56} /></div>
          )}
          <button
            onClick={onClose}
            aria-label="Close details"
            className="absolute top-3 right-3 bg-white/90 rounded-full p-1.5 shadow"
          >
            <X size={20} />
          </button>
          <span className="absolute left-3 bottom-3 text-[10px] uppercase tracking-wider bg-white/90 text-[#1f4429] rounded-full px-2 py-1 font-semibold">
            {categoryName}
          </span>
        </div>

        <div className="p-5">
          <div className="flex items-start gap-2">
            <h2 className="text-xl font-bold leading-tight flex-1">{item.name}</h2>
            {item.is_veg === true && (
              <span title="Vegetarian" className="mt-1 w-4 h-4 border-2 border-green-700 grid place-items-center shrink-0">
                <span className="w-1.5 h-1.5 bg-green-700 rounded-full" />
              </span>
            )}
            {item.is_veg === false && (
              <span title="Non-vegetarian" className="mt-1 w-4 h-4 border-2 border-red-700 grid place-items-center shrink-0">
                <span className="w-1.5 h-1.5 bg-red-700 rounded-full" />
              </span>
            )}
          </div>
          <div className="text-lg font-bold text-[#1f4429] mt-1">{formatINR(Math.round(item.price_inr * 100))}</div>

          <div className="mt-3">
            <div className="text-xs uppercase tracking-wider text-neutral-500 mb-1">About this dish</div>
            <p className="text-[15px] leading-relaxed text-[#2a2a24]">
              {description || 'No description added yet. Ask our staff for details.'}
            </p>
          </div>

          {item.is_sold_out && (
            <p className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              Sold out right now
            </p>
          )}
          <p className="text-xs text-neutral-500 mt-4">Prepared fresh to order · Pay at the counter</p>

          <div className="mt-4 flex items-center gap-3">
            {qty === 0 ? (
              <button
                onClick={() => cart.add({ itemId: item.id, name: item.name, price: Number(item.price_inr) })}
                className="flex-1 bg-[#1f4429] text-white rounded-xl py-3 font-semibold flex items-center justify-center gap-2"
              >
                <Plus size={18} /> Add to cart
              </button>
            ) : (
              <>
                <div className="flex items-center gap-4 bg-white border border-[#d8cdb4] rounded-xl px-3 py-2.5">
                  <button onClick={() => cart.dec(item.id)} aria-label={`Remove one ${item.name}`}><Minus size={18} /></button>
                  <span className="font-bold w-5 text-center">{qty}</span>
                  <button onClick={() => cart.inc(item.id)} aria-label={`Add one ${item.name}`}><Plus size={18} /></button>
                </div>
                <button
                  onClick={onClose}
                  className="flex-1 border border-[#1f4429] text-[#1f4429] rounded-xl py-3 font-semibold"
                >
                  Keep browsing
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
