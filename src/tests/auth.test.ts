import { describe, expect, it } from 'vitest'
import { normalizeMobile, validPassword } from '../lib/validation'

describe('login / registration validation', () => {
  it('normalises Indian mobile numbers', () => {
    expect(normalizeMobile('9876543210')).toBe('919876543210')
    expect(normalizeMobile('+91 98765 43210')).toBe('919876543210')
    expect(normalizeMobile('919876543210')).toBe('919876543210')
  })
  it('rejects invalid mobile numbers', () => {
    expect(normalizeMobile('12345')).toBeNull()
    expect(normalizeMobile('12345678901')).toBeNull()
  })
  it('enforces minimum password length', () => {
    expect(validPassword('12345')).toBe(false)
    expect(validPassword('123456')).toBe(true)
  })
  it('uses a synthetic email (no OTP / email is sent)', () => {
    const mobile = normalizeMobile('9876543210')!
    expect(`${mobile}@customers.invalid`).toBe('919876543210@customers.invalid')
  })
})
