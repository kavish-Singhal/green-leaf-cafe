/**
 * Server-style money math, shared by the app and the unit tests.
 * All amounts are integer paise to avoid floating point rounding errors.
 * The Edge Function uses its own copy (Edge Functions cannot import app code).
 */

export function rupeesToPaise(value: number): number {
  if (!Number.isFinite(value)) throw new Error('Invalid amount')
  return Math.round(value * 100)
}

export type PricedItem = { id: string; pricePaise: number }
export type CartLine = { itemId: string; quantity: number }

export type Totals = {
  subtotalPaise: number
  taxPaise: number
  serviceChargePaise: number
  totalPaise: number
}

export function calculateTotals(
  cartLines: CartLine[],
  menu: PricedItem[],
  taxPercent = 0,
  serviceChargePercent = 0,
): Totals {
  const priceById = new Map(menu.map((i) => [i.id, i.pricePaise]))
  let subtotal = 0
  for (const line of cartLines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) {
      throw new Error('Invalid quantity')
    }
    const p = priceById.get(line.itemId)
    if (p === undefined) throw new Error('Item not available')
    subtotal += p * line.quantity
  }
  const tax = Math.round((subtotal * taxPercent) / 100)
  const service = Math.round((subtotal * serviceChargePercent) / 100)
  return {
    subtotalPaise: subtotal,
    taxPaise: tax,
    serviceChargePaise: service,
    totalPaise: subtotal + tax + service,
  }
}

export function formatINR(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(paise / 100)
}
