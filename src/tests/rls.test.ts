import { describe, expect, it } from 'vitest'
import fs from 'node:fs'

const sql = fs.readFileSync('supabase/migrations/0001_initial.sql', 'utf8')

/**
 * Static verification of the RLS contract. Live RLS behaviour is checked with
 * supabase/tests/rls.test.sql against a running Supabase database.
 */
describe('RLS contract in migration', () => {
  it('grants anon/authenticated table access (RLS still filters rows)', () => {
    expect(sql).toContain('grant select on all tables in schema public to anon, authenticated')
    expect(sql).toContain('grant usage on schema public to anon, authenticated')
  })
  it('enables RLS on every business table', () => {
    for (const table of ['business_settings', 'owners', 'customer_profiles', 'menu_categories', 'menu_items', 'orders', 'order_items', 'payments', 'order_events', 'auth_attempts']) {
      expect(sql).toContain(`alter table public.${table} enable row level security`)
    }
  })
  it('never treats any authenticated user as owner', () => {
    expect(sql).toContain('select 1 from public.owners o where o.user_id = auth.uid()')
    expect(sql).not.toMatch(/using\s*\(\s*auth\.role\s*=\s*'authenticated'\s*\)/)
  })
  it('restricts orders to the owning customer', () => {
    expect(sql).toContain('orders_self_read on public.orders for select using (customer_user_id = auth.uid())')
  })
  it('restricts order items via the parent order', () => {
    expect(sql).toContain('exists (select 1 from public.orders o where o.id = order_id and o.customer_user_id = auth.uid())')
  })
  it('keeps admin tables owner-only', () => {
    expect(sql).toContain('payments_owner_read on public.payments for select using (public.is_owner())')
    expect(sql).toContain('auth_attempts_owner_read on public.auth_attempts for select using (public.is_owner())')
  })
  it('does not allow client-side inserts into orders', () => {
    expect(sql).not.toContain('orders_self_insert')
    expect(sql).toContain('orders_owner_all on public.orders for all using (public.is_owner())')
  })
})
