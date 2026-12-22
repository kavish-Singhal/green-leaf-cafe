/**
 * Google Sheet menu parsing. Pure TypeScript with no runtime imports so the
 * same file runs in the Supabase Edge Function (Deno) and in Vitest (Node).
 *
 * Expected sheet layout (row 1 = headers, any order; extra columns ignored):
 *   Category | Item | Price | Description | Photo URL | Veg | Sold out | Visible | Sort order
 *
 * Header names are matched loosely (case, spaces, underscores ignored), and a
 * few common aliases are accepted. A title row above the header is tolerated.
 */

export type SheetItem = {
  category: string
  name: string
  price: number
  description: string
  photoUrl: string
  isVeg: boolean | null
  isSoldOut: boolean
  isVisible: boolean
  sortOrder: number
  categorySortOrder: number
}

export type SheetParseResult = { items: SheetItem[]; warnings: string[] }

export type SheetField =
  | 'category' | 'name' | 'price' | 'description' | 'photoUrl'
  | 'isVeg' | 'isSoldOut' | 'isVisible' | 'sortOrder' | 'categorySortOrder'

const HEADER_ALIASES: Record<SheetField, string[]> = {
  category: ['category', 'categoryname', 'section', 'menucategory', 'cat'],
  name: ['item', 'itemname', 'name', 'dish', 'dishname', 'menuitem', 'itemnamemenu'],
  price: ['price', 'priceinr', 'priceinrupees', 'price rupees', 'rate', 'amount', 'mrp', 'cost'],
  description: ['description', 'desc', 'details', 'detail', 'about', 'fooddescription', 'itemdescription', 'fooddetails'],
  photoUrl: ['photo', 'photourl', 'photolink', 'image', 'imageurl', 'imagelink', 'picture', 'pictureurl', 'img', 'imgurl'],
  isVeg: ['veg', 'isveg', 'vegetarian', 'vegnonveg', 'foodtype', 'type'],
  isSoldOut: ['soldout', 'outofstock', 'sold', 'unavailable', 'soldouttoday'],
  isVisible: ['visible', 'isvisible', 'show', 'shown', 'display', 'displayed', 'enabled'],
  sortOrder: ['sortorder', 'order', 'position', 'sort', 'sortno', 'itemorder', 'displayorder'],
  categorySortOrder: ['categoryorder', 'categorysortorder', 'catsort', 'sectionorder'],
}

const keyOf = (header: string) => String(header ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

const ALIAS_TO_FIELD = new Map<string, SheetField>()
for (const [field, aliases] of Object.entries(HEADER_ALIASES) as [SheetField, string[]][]) {
  for (const alias of aliases) ALIAS_TO_FIELD.set(keyOf(alias), field)
}

/** RFC 4180 style CSV parser: quoted fields, escaped quotes, embedded newlines, CRLF. */
export function parseCsv(input: string): string[][] {
  const text = String(input ?? '').replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ } else inQuotes = false
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field); field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field); field = ''
      rows.push(row); row = []
    } else {
      field += ch
    }
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row) }
  return rows
}

/** Parses a price cell. Accepts 120, "120.00", "₹120", "Rs. 1,200", "120/-". */
export function parsePrice(raw: unknown): { value: number; ok: boolean; empty: boolean } {
  const text = String(raw ?? '').trim()
  if (!text) return { value: 0, ok: true, empty: true }
  const cleaned = text
    .replace(/(?:₹|rs\.?|inr|rupees?)/gi, '')
    .replace(/\/-?$/, '')
    .replace(/[,\s]/g, '')
  if (!cleaned || cleaned === '-') return { value: 0, ok: true, empty: true }
  const n = Number(cleaned)
  if (!Number.isFinite(n)) return { value: 0, ok: false, empty: false }
  if (n < 0) return { value: 0, ok: false, empty: false }
  return { value: Math.round(n * 100) / 100, ok: true, empty: false }
}

/** Parses yes/no style cells. Unknown or blank values fall back. */
export function parseBool(raw: unknown, fallback: boolean): boolean {
  const s = String(raw ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
  if (!s) return fallback
  if (['yes', 'y', 'true', '1', 'on', 'show', 'visible', 'available', 'open', 'haan', 'ha'].includes(s)) return true
  if (['no', 'n', 'false', '0', 'off', 'hide', 'hidden', 'unavailable', 'sold', 'out', 'closed'].includes(s)) return false
  return fallback
}

/** Veg column is tri-state: blank stays unknown (null). */
export function parseVeg(raw: unknown): boolean | null {
  const s = String(raw ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
  if (!s) return null
  if (['veg', 'yes', 'y', 'true', '1', 'v', 'vegetarian', 'green'].includes(s)) return true
  if (['nonveg', 'egg', 'no', 'n', 'false', '0', 'non', 'nonvegetarian', 'red'].includes(s)) return false
  return null
}

/**
 * Normalises image links. Google Drive share links are rewritten to the
 * thumbnail endpoint so they render directly in an <img> tag. Anything that is
 * not a plain http(s) link is dropped.
 */
export function normalizePhotoUrl(raw: unknown): string {
  let s = String(raw ?? '').trim()
  if (!s) return ''
  const formula = s.match(/^=\s*IMAGE\(\s*"([^"]+)"/i)
  if (formula) s = formula[1].trim()
  s = s.replace(/&amp;/g, '&')
  if (!/^https?:\/\//i.test(s)) return ''
  if (/drive\.google\.com/i.test(s) || /docs\.google\.com/i.test(s)) {
    const byPath = s.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=|thumbnail\?id=)([A-Za-z0-9_-]{10,})/i)
    const byQuery = s.match(/[?&]id=([A-Za-z0-9_-]{10,})/)
    const id = byPath?.[1] ?? byQuery?.[1]
    if (id) return `https://drive.google.com/thumbnail?id=${id}&sz=w1000`
  }
  return s
}

/** Finds the header row and maps each recognised field to a column index. */
export function findHeader(rows: unknown[][]): { headerIndex: number; columns: Partial<Record<SheetField, number>> } | null {
  const limit = Math.min(rows.length, 8)
  for (let r = 0; r < limit; r++) {
    const row = rows[r] ?? []
    const columns: Partial<Record<SheetField, number>> = {}
    row.forEach((cell, c) => {
      const field = ALIAS_TO_FIELD.get(keyOf(String(cell ?? '')))
      if (field && columns[field] === undefined) columns[field] = c
    })
    if (columns.category !== undefined && columns.name !== undefined && columns.price !== undefined) {
      return { headerIndex: r, columns }
    }
  }
  return null
}

/**
 * Parses a sheet matrix (with header row) into validated menu items.
 * Rows without a Category or Item are skipped with a warning. Duplicate
 * Category + Item rows: the last row wins.
 */
export function parseSheetRows(rowsIn: unknown[][]): SheetParseResult {
  const rows = Array.isArray(rowsIn) ? rowsIn : []
  const warnings: string[] = []
  const header = findHeader(rows)
  if (!header) {
    return {
      items: [],
      warnings: ['Header row not found. Row 1 needs at least Category, Item and Price columns.'],
    }
  }
  const { headerIndex, columns } = header
  const cell = (row: unknown[], field: SheetField): string => {
    const c = columns[field]
    if (c === undefined) return ''
    return String(row[c] ?? '').trim()
  }

  const items: SheetItem[] = []
  const indexByKey = new Map<string, number>()
  const autoSort = new Map<string, number>()
  const categoryOrder = new Map<string, number>()

  for (let r = headerIndex + 1; r < rows.length; r++) {
    const row = rows[r] ?? []
    if (!row.some((v) => String(v ?? '').trim() !== '')) continue
    const sheetRow = r + 1

    const category = cell(row, 'category')
    const name = cell(row, 'name')
    if (!category || !name) {
      warnings.push(`Row ${sheetRow}: missing Category or Item, row skipped.`)
      continue
    }

    const priceInfo = parsePrice(cell(row, 'price'))
    if (!priceInfo.ok) warnings.push(`Row ${sheetRow}: price "${cell(row, 'price')}" not understood, saved as free (hidden).`)
    else if (priceInfo.empty) warnings.push(`Row ${sheetRow}: no price for "${name}", saved as hidden until priced.`)

    const description = cell(row, 'description').slice(0, 600)
    const rawPhoto = cell(row, 'photoUrl')
    const photoUrl = normalizePhotoUrl(rawPhoto)
    if (rawPhoto && !photoUrl) warnings.push(`Row ${sheetRow}: photo link for "${name}" is not an http(s) URL, ignored.`)

    const visibleRaw = cell(row, 'isVisible')
    const isVisible = visibleRaw ? parseBool(visibleRaw, priceInfo.value > 0) : priceInfo.value > 0

    const catKey = category.toLowerCase()
    let catOrder = categoryOrder.get(catKey)
    if (catOrder === undefined) { catOrder = 0; categoryOrder.set(catKey, 0) }
    const explicitCatOrder = Number(cell(row, 'categorySortOrder'))
    if (Number.isFinite(explicitCatOrder) && explicitCatOrder > 0) categoryOrder.set(catKey, explicitCatOrder)

    let sortOrder = Number(cell(row, 'sortOrder'))
    if (!Number.isFinite(sortOrder) || sortOrder <= 0 || cell(row, 'sortOrder') === '') {
      const next = (autoSort.get(catKey) ?? 0) + 10
      autoSort.set(catKey, next)
      sortOrder = next
    }

    const item: SheetItem = {
      category: category.slice(0, 120),
      name: name.slice(0, 160),
      price: priceInfo.value,
      description,
      photoUrl,
      isVeg: parseVeg(cell(row, 'isVeg')),
      isSoldOut: parseBool(cell(row, 'isSoldOut'), false),
      isVisible,
      sortOrder: Math.round(sortOrder),
      categorySortOrder: Number.isFinite(explicitCatOrder) && explicitCatOrder > 0 ? Math.round(explicitCatOrder) : 0,
    }

    const key = `${catKey}\u0000${name.toLowerCase()}`
    const existing = indexByKey.get(key)
    if (existing !== undefined) {
      warnings.push(`Row ${sheetRow}: duplicate "${name}" in "${category}", the later row is used.`)
      items[existing] = item
    } else {
      indexByKey.set(key, items.length)
      items.push(item)
    }
  }

  // Apply explicit category order (if the sheet has a Category order column).
  for (const item of items) {
    const explicit = categoryOrder.get(item.category.toLowerCase()) ?? 0
    item.categorySortOrder = explicit
  }

  if (items.length === 0 && warnings.length === 0) warnings.push('No menu rows found below the header row.')
  return { items, warnings }
}

/** Convenience: CSV text straight to parsed items. */
export function parseSheetCsv(csvText: string): SheetParseResult {
  return parseSheetRows(parseCsv(csvText))
}

/**
 * Turns common Google Sheets links into a CSV export link:
 *   - Publish to web HTML link  (.../d/e/<id>/pubhtml?gid=...) -> .../d/e/<id>/pub?...&output=csv
 *   - Publish to web CSV link   (.../pub?...)                   -> adds output=csv if missing
 *   - Normal share/edit link    (.../d/<id>/edit#gid=...)      -> .../d/<id>/export?format=csv&gid=...
 *   - Normal share/view link    (.../d/<id>/view?...)          -> .../d/<id>/export?format=csv&gid=...
 */
export function toCsvExportUrl(url: string): string {
  const s = String(url ?? '').trim()
  if (!s) return ''
  try {
    const u = new URL(s)
    if (/docs\.google\.com$/i.test(u.hostname) && u.pathname.includes('/spreadsheets/')) {
      const gid = u.searchParams.get('gid') || (s.match(/#gid=(\d+)/)?.[1] ?? '')

      if (/\/spreadsheets\/d\/e\//i.test(u.pathname)) {
        // Published to the web. The page you copy from the browser is "pubhtml";
        // the CSV endpoint is "pub".
        u.pathname = u.pathname.replace(/\/pubhtml\/?$/i, '/pub')
        if (u.pathname.endsWith('/pub')) {
          u.searchParams.set('output', 'csv')
          return u.toString()
        }
      }

      const sheetMatch = u.pathname.match(/^(.*\/spreadsheets\/d\/[^/]+)\/(?:edit|view|export)\/?$/i)
      if (sheetMatch) {
        u.pathname = `${sheetMatch[1]}/export`
        u.hash = ''
        u.search = ''
        u.searchParams.set('format', 'csv')
        if (gid) u.searchParams.set('gid', gid)
        return u.toString()
      }

      if (u.pathname.includes('/edit') || u.pathname.includes('/pub')) {
        if (!u.searchParams.has('output')) u.searchParams.set('output', 'csv')
      }
    }
    return u.toString()
  } catch {
    return s
  }
}

/** Converts a 2D array of cell values (e.g. from Apps Script getDisplayValues) to strings. */
export function normalizeRows(rows: unknown): string[][] {
  if (!Array.isArray(rows)) return []
  return rows.map((row) => (Array.isArray(row) ? row.map((v) => (v === null || v === undefined ? '' : String(v))) : []))
}
