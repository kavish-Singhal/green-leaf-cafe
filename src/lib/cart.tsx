import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type CartLine = { itemId: string; quantity: number; name: string; price: number }
type CartState = {
  lines: CartLine[]
  note: string
  tableNumber: number | null
  add: (line: Omit<CartLine, 'quantity'>) => void
  inc: (itemId: string) => void
  dec: (itemId: string) => void
  remove: (itemId: string) => void
  setNote: (n: string) => void
  clear: () => void
}

const CartContext = createContext<CartState | null>(null)
const KEY = 'glc-cart-v1'

function readInitial(): { lines: CartLine[]; note: string } {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  return { lines: [], note: '' }
}

/** Cart lives in localStorage so it survives the login step at checkout. */
export function CartProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(readInitial)
  const tableNumber = useMemo(() => {
    const t = new URLSearchParams(location.search).get('table')
    if (!t) return null
    const n = Number(t)
    return Number.isInteger(n) && n > 0 && n <= 100 ? n : null
  }, [])

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify({ lines: state.lines, note: state.note })) }, [state])

  const value: CartState = {
    ...state,
    tableNumber,
    add: (line) => setState((s) => {
      const found = s.lines.find((l) => l.itemId === line.itemId)
      return { ...s, lines: found
        ? s.lines.map((l) => l.itemId === line.itemId ? { ...l, quantity: Math.min(99, l.quantity + 1) } : l)
        : [...s.lines, { ...line, quantity: 1 }] }
    }),
    inc: (id) => setState((s) => ({ ...s, lines: s.lines.map((l) => l.itemId === id ? { ...l, quantity: Math.min(99, l.quantity + 1) } : l) })),
    dec: (id) => setState((s) => ({ ...s, lines: s.lines.flatMap((l) => l.itemId === id ? (l.quantity > 1 ? [{ ...l, quantity: l.quantity - 1 }] : []) : [l]) })),
    remove: (id) => setState((s) => ({ ...s, lines: s.lines.filter((l) => l.itemId !== id) })),
    setNote: (note) => setState((s) => ({ ...s, note })),
    clear: () => setState({ lines: [], note: '' }),
  }
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const c = useContext(CartContext)
  if (!c) throw new Error('CartProvider missing')
  return c
}
