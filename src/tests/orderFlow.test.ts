import { describe, expect, it } from 'vitest'
import { canTransition } from '../lib/orderFlow'

describe('order status flow', () => {
  it('follows Placed → Accepted → Preparing → Ready → Completed', () => {
    expect(canTransition('placed', 'accepted')).toBe(true)
    expect(canTransition('accepted', 'preparing')).toBe(true)
    expect(canTransition('preparing', 'ready')).toBe(true)
    expect(canTransition('ready', 'completed')).toBe(true)
  })
  it('allows cancellation before completion', () => {
    expect(canTransition('placed', 'cancelled')).toBe(true)
    expect(canTransition('ready', 'cancelled')).toBe(true)
  })
  it('does not allow skipping or going backwards', () => {
    expect(canTransition('placed', 'ready')).toBe(false)
    expect(canTransition('completed', 'placed')).toBe(false)
    expect(canTransition('cancelled', 'accepted')).toBe(false)
  })
})
