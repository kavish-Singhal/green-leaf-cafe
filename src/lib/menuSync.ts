import { supabase } from './supabase'
import { parseSheetCsv } from '../../supabase/functions/_shared/menuSheet'
import type { MenuCategory, MenuItem } from './api'

export type DirectSyncResult = {
  message: string
  warnings: string[]
  warningCount: number
  counts: { categories_created: number; inserted: number; updated: number; hidden: number; seen: number }
}

type ItemPayload = {
  category_id: string
  name: string
  description: string | null
  price_inr: number
  photo_url: string | null
  is_veg: boolean | null
  is_sold_out: boolean
  is_visible: boolean
  sort_order: number
}

/**
 * Syncs a CSV straight from the browser into menu_categories / menu_items using
 * the owner's Supabase session. RLS (`is_owner()`) is the access control, so
 * this needs no Edge Function and no extra migration: only an owner login.
 * Used by the "push a CSV file from this device" control in Admin > Menu.
 */
export async function syncMenuDirect(csv: string, opts: { hideMissing?: boolean } = {}): Promise<DirectSyncResult> {
  const parsed = parseSheetCsv(csv)
  if (parsed.items.length === 0) throw new Error(parsed.warnings.join(' ') || 'No menu rows found in the CSV.')

  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError || !authData.user) throw new Error('Please log in as the owner first.')
  const { data: ownerRow, error: ownerError } = await supabase
    .from('owners').select('user_id').eq('user_id', authData.user.id).maybeSingle()
  if (ownerError) throw new Error(ownerError.message)
  if (!ownerRow) throw new Error('This account is not the owner account.')

  const warnings = [...parsed.warnings]

  const [catsRes, itemsRes] = await Promise.all([
    supabase.from('menu_categories').select('id,name,sort_order'),
    supabase.from('menu_items').select('*'),
  ])
  if (catsRes.error) throw new Error(`Could not load categories: ${catsRes.error.message}`)
  if (itemsRes.error) throw new Error(`Could not load menu items: ${itemsRes.error.message}`)

  const categories = new Map<string, MenuCategory>()
  let maxSort = 0
  for (const c of (catsRes.data ?? []) as MenuCategory[]) {
    categories.set(c.name.trim().toLowerCase(), c)
    maxSort = Math.max(maxSort, Number(c.sort_order) || 0)
  }

  // Explicit "Category order" values from the CSV, if any.
  const explicitCatOrder = new Map<string, number>()
  for (const it of parsed.items) {
    if (it.categorySortOrder > 0) explicitCatOrder.set(it.category.trim().toLowerCase(), it.categorySortOrder)
  }

  let categoriesCreated = 0
  for (const row of parsed.items) {
    const key = row.category.trim().toLowerCase()
    if (categories.has(key)) continue
    const explicit = explicitCatOrder.get(key) ?? 0
    const sort_order = explicit > 0 ? explicit : (maxSort += 10)
    const { data, error } = await supabase
      .from('menu_categories')
      .insert({ name: row.category.trim(), sort_order, is_visible: true })
      .select('id,name,sort_order')
      .single()
    if (error || !data) throw new Error(`Could not create category "${row.category}": ${error?.message ?? 'no data'}`)
    categories.set(key, data as MenuCategory)
    categoriesCreated++
  }

  for (const [key, order] of explicitCatOrder) {
    const cat = categories.get(key)
    if (cat && Number(cat.sort_order) !== order) {
      const { error } = await supabase.from('menu_categories').update({ sort_order: order }).eq('id', cat.id)
      if (error) warnings.push(`Could not reorder category "${cat.name}": ${error.message}`)
    }
  }

  const existingByKey = new Map<string, MenuItem>()
  for (const it of (itemsRes.data ?? []) as MenuItem[]) {
    existingByKey.set(`${it.category_id}\u0000${it.name.trim().toLowerCase()}`, it)
  }

  const inserts: ItemPayload[] = []
  const updates: { id: string; values: ItemPayload }[] = []
  const seenIds = new Set<string>()

  for (const row of parsed.items) {
    const cat = categories.get(row.category.trim().toLowerCase())!
    const values: ItemPayload = {
      category_id: cat.id,
      name: row.name.trim(),
      description: row.description.trim() || null,
      price_inr: row.price,
      photo_url: row.photoUrl.trim() || null,
      is_veg: row.isVeg,
      is_sold_out: row.isSoldOut,
      is_visible: row.isVisible,
      sort_order: row.sortOrder,
    }
    const ex = existingByKey.get(`${cat.id}\u0000${values.name.toLowerCase()}`)
    if (!ex) {
      inserts.push(values)
      continue
    }
    seenIds.add(ex.id)
    const changed =
      ex.name !== values.name ||
      (ex.description ?? '') !== (values.description ?? '') ||
      Number(ex.price_inr) !== Number(values.price_inr) ||
      (ex.photo_url ?? '') !== (values.photo_url ?? '') ||
      (ex.is_veg ?? null) !== values.is_veg ||
      ex.is_sold_out !== values.is_sold_out ||
      ex.is_visible !== values.is_visible ||
      Number(ex.sort_order) !== values.sort_order
    if (changed) updates.push({ id: ex.id, values })
  }

  for (let i = 0; i < inserts.length; i += 100) {
    const { error } = await supabase.from('menu_items').insert(inserts.slice(i, i + 100))
    if (error) throw new Error(`Could not add dishes: ${error.message}`)
  }

  let updated = 0
  const CHUNK = 20
  for (let i = 0; i < updates.length; i += CHUNK) {
    const chunk = updates.slice(i, i + CHUNK)
    const results = await Promise.all(chunk.map((u) => supabase.from('menu_items').update(u.values).eq('id', u.id)))
    const failed = results.find((r) => r.error)
    if (failed?.error) throw new Error(`Could not update a dish: ${failed.error.message}`)
    updated += chunk.length
  }

  let hidden = 0
  if (opts.hideMissing) {
    // Only dishes that already existed and are visible now, but are absent from the CSV.
    const missingIds = (itemsRes.data ?? [])
      .filter((it) => (it as MenuItem).is_visible && !seenIds.has((it as MenuItem).id))
      .map((it) => (it as MenuItem).id)
    for (let i = 0; i < missingIds.length; i += 100) {
      const { error } = await supabase.from('menu_items').update({ is_visible: false }).in('id', missingIds.slice(i, i + 100))
      if (error) throw new Error(`Could not hide removed dishes: ${error.message}`)
    }
    hidden = missingIds.length
  }

  const counts = { categories_created: categoriesCreated, inserted: inserts.length, updated, hidden, seen: parsed.items.length }
  return {
    message: `Synced ${parsed.items.length} rows: ${counts.inserted} new, ${counts.updated} updated, ${counts.hidden} hidden, ${counts.categories_created} new categories.`,
    warnings: warnings.slice(0, 40),
    warningCount: warnings.length,
    counts,
  }
}
