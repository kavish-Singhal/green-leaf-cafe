import { describe, expect, it } from 'vitest'
import { calculateTotals } from '../lib/money'

const menu = [
  { id: 'a', pricePaise: 7000 },
  { id: 'b', pricePaise: 12050 },
]

describe('server-style total calculation', () => {
  it('multiplies price by quantity', () => {
    expect(calculateTotals([{ itemId: 'a', quantity: 2 }], menu).totalPaise).toBe(14000)
  })
  it('adds tax and service charge in paise', () => {
    const t = calculateTotals([{ itemId: 'a', quantity: 1 }], menu, 5, 2)
    expect(t).toEqual({ subtotalPaise: 7000, taxPaise: 350, serviceChargePaise: 140, totalPaise: 7490 })
  })
  it('ignores browser-supplied amounts (no amount field is accepted)', () => {
    const t = calculateTotals([{ itemId: 'b', quantity: 1 }], menu)
    expect(t.totalPaise).toBe(12050)
  })
  it('rejects unknown items and bad quantities', () => {
    expect(() => calculateTotals([{ itemId: 'x', quantity: 1 }], menu)).toThrow()
    expect(() => calculateTotals([{ itemId: 'a', quantity: 0 }], menu)).toThrow()
  })
})
