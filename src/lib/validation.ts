/** Indian mobile validation. Accepts 10 digits, with optional +91 / 91 prefix. */
export function normalizeMobile(raw: string): string | null {
  let s = (raw || '').replace(/\D/g, '')
  if (s.length === 10) s = '91' + s
  if (s.length === 12 && s.startsWith('91')) return s
  return null
}
export function validPassword(p: string): boolean {
  return p.length >= 6 && p.length <= 128
}
