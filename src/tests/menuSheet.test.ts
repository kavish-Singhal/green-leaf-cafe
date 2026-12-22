import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import {
  findHeader,
  normalizePhotoUrl,
  normalizeRows,
  parseBool,
  parseCsv,
  parsePrice,
  parseSheetCsv,
  parseSheetRows,
  parseVeg,
  toCsvExportUrl,
} from '../../supabase/functions/_shared/menuSheet'

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, embedded newlines, CRLF and BOM', () => {
    const csv = '\uFEFFCategory,Item,Description\r\nSandwiches,Veg Sandwich,"Fresh, toasted ""classic"""\r\nA,B,"line1\nline2"\n'
    const rows = parseCsv(csv)
    expect(rows[0]).toEqual(['Category', 'Item', 'Description'])
    expect(rows[1]).toEqual(['Sandwiches', 'Veg Sandwich', 'Fresh, toasted "classic"'])
    expect(rows[2]).toEqual(['A', 'B', 'line1\nline2'])
  })

  it('ignores a trailing newline instead of adding a blank row', () => {
    expect(parseCsv('a,b\n1,2\n')).toEqual([['a', 'b'], ['1', '2']])
  })
})

describe('cell parsing', () => {
  it('parses prices with currency symbols, commas and /- suffix', () => {
    expect(parsePrice('120').value).toBe(120)
    expect(parsePrice('₹120.50').value).toBe(120.5)
    expect(parsePrice('Rs. 1,200').value).toBe(1200)
    expect(parsePrice('INR 240/-').value).toBe(240)
    expect(parsePrice('').empty).toBe(true)
    expect(parsePrice('abc').ok).toBe(false)
    expect(parsePrice('-5').ok).toBe(false)
  })

  it('parses yes/no style flags with a fallback', () => {
    expect(parseBool('yes', false)).toBe(true)
    expect(parseBool('No', true)).toBe(false)
    expect(parseBool('', true)).toBe(true)
    expect(parseBool('maybe', false)).toBe(false)
  })

  it('keeps veg marker tri-state', () => {
    expect(parseVeg('')).toBeNull()
    expect(parseVeg('Veg')).toBe(true)
    expect(parseVeg('yes')).toBe(true)
    expect(parseVeg('Non-Veg')).toBe(false)
    expect(parseVeg('egg')).toBe(false)
    expect(parseVeg('???')).toBeNull()
  })

  it('normalises Google Drive and formula photo links', () => {
    expect(normalizePhotoUrl('https://drive.google.com/file/d/abc1234567890/view?usp=sharing'))
      .toBe('https://drive.google.com/thumbnail?id=abc1234567890&sz=w1000')
    expect(normalizePhotoUrl('https://drive.google.com/open?id=abc1234567890'))
      .toBe('https://drive.google.com/thumbnail?id=abc1234567890&sz=w1000')
    expect(normalizePhotoUrl('https://drive.google.com/uc?export=view&id=abc1234567890'))
      .toBe('https://drive.google.com/thumbnail?id=abc1234567890&sz=w1000')
    expect(normalizePhotoUrl('=IMAGE("https://example.com/pizza.jpg")')).toBe('https://example.com/pizza.jpg')
    expect(normalizePhotoUrl('https://cdn.example.com/a.webp?a=1&amp;b=2')).toBe('https://cdn.example.com/a.webp?a=1&b=2')
    expect(normalizePhotoUrl('not a link')).toBe('')
    expect(normalizePhotoUrl('javascript:alert(1)')).toBe('')
  })

  it('turns Google Sheets links into CSV export links', () => {
    // Publish to web HTML link (what the browser copies) -> CSV endpoint
    expect(toCsvExportUrl('https://docs.google.com/spreadsheets/d/e/2PACX-XYZ/pubhtml?gid=1779865320&single=true'))
      .toBe('https://docs.google.com/spreadsheets/d/e/2PACX-XYZ/pub?gid=1779865320&single=true&output=csv')
    // Publish to web CSV link
    expect(toCsvExportUrl('https://docs.google.com/spreadsheets/d/e/XYZ/pub?gid=0&single=true'))
      .toBe('https://docs.google.com/spreadsheets/d/e/XYZ/pub?gid=0&single=true&output=csv')
    // Normal edit/view link (shared as "anyone with the link")
    expect(toCsvExportUrl('https://docs.google.com/spreadsheets/d/ABC/edit?gid=0#gid=0'))
      .toBe('https://docs.google.com/spreadsheets/d/ABC/export?format=csv&gid=0')
    expect(toCsvExportUrl('https://docs.google.com/spreadsheets/d/ABC/edit#gid=42'))
      .toBe('https://docs.google.com/spreadsheets/d/ABC/export?format=csv&gid=42')
    expect(toCsvExportUrl('https://docs.google.com/spreadsheets/d/ABC/view'))
      .toBe('https://docs.google.com/spreadsheets/d/ABC/export?format=csv')
    expect(toCsvExportUrl('https://example.com/menu.csv')).toBe('https://example.com/menu.csv')
  })

  it('normalises rows from Apps Script', () => {
    expect(normalizeRows([['A', 1, null, undefined]])).toEqual([['A', '1', '', '']])
    expect(normalizeRows('nope')).toEqual([])
  })
})

describe('parseSheetRows', () => {
  const sheet = [
    ['GREEN LEAF CAFE MENU'],
    ['Section', 'Dish', 'Rate (₹)', 'Details', 'Image', 'Veg', 'Sold out', 'Visible', 'Position'],
    ['Sandwiches', 'Veg Sandwich', '₹70', 'Fresh, toasted', 'https://drive.google.com/file/d/abc1234567890/view', 'yes', 'no', '', ''],
    ['Sandwiches', 'Tandoori Sandwich', '90', 'Smoky', '', '', 'yes', 'yes', ''],
    ['Pizzas', 'Veg Pizza', '1,200', 'Cheesy', 'https://example.com/p.jpg', 'veg', '', 'no', '5'],
    ['Beverages', 'Mineral Water', '', 'Bottle', '', '', '', '', ''],
    ['', '', '', '', '', '', '', '', ''],
  ]

  it('finds the header below a title row and maps aliases', () => {
    const header = findHeader(sheet)
    expect(header?.headerIndex).toBe(1)
    expect(header?.columns.category).toBe(0)
    expect(header?.columns.name).toBe(1)
    expect(header?.columns.price).toBe(2)
  })

  it('parses items, keeps row order as default sort and applies explicit position', () => {
    const { items } = parseSheetRows(sheet)
    expect(items.map((i) => i.name)).toEqual(['Veg Sandwich', 'Tandoori Sandwich', 'Veg Pizza', 'Mineral Water'])
    const [veg, tandoori, pizza, water] = items
    expect(veg).toMatchObject({
      category: 'Sandwiches', price: 70, description: 'Fresh, toasted', isVeg: true,
      isSoldOut: false, isVisible: true, sortOrder: 10,
      photoUrl: 'https://drive.google.com/thumbnail?id=abc1234567890&sz=w1000',
    })
    expect(tandoori).toMatchObject({ price: 90, isVeg: null, isSoldOut: true, isVisible: true, sortOrder: 20 })
    expect(pizza).toMatchObject({ category: 'Pizzas', price: 1200, isVeg: true, isVisible: false, sortOrder: 5 })
    // Blank price -> hidden until priced, with a warning.
    expect(water).toMatchObject({ price: 0, isVisible: false })
  })

  it('warns about blank prices', () => {
    const { warnings } = parseSheetRows(sheet)
    expect(warnings.some((w) => w.includes('Mineral Water') && w.includes('no price'))).toBe(true)
  })

  it('lets the last duplicate row win and warns', () => {
    const { items, warnings } = parseSheetRows([
      ['Category', 'Item', 'Price', 'Description'],
      ['Momos', 'Steam Momos', '60', 'old'],
      ['Momos', 'steam momos', '65', 'new'],
    ])
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ name: 'steam momos', price: 65, description: 'new' })
    expect(warnings.some((w) => w.includes('duplicate'))).toBe(true)
  })

  it('skips rows without a category or item and drops bad photo links', () => {
    const { items, warnings } = parseSheetRows([
      ['Category', 'Item', 'Price', 'Photo URL'],
      ['', 'Orphan', '10', ''],
      ['Snacks', '', '10', ''],
      ['Snacks', 'Fries', '80', 'ftp://bad'],
    ])
    expect(items.map((i) => i.name)).toEqual(['Fries'])
    expect(items[0].photoUrl).toBe('')
    expect(warnings.filter((w) => w.includes('skipped'))).toHaveLength(2)
    expect(warnings.some((w) => w.includes('photo link'))).toBe(true)
  })

  it('reports a missing header instead of guessing', () => {
    const result = parseSheetCsv('Just,Some,Columns\n1,2,3')
    expect(result.items).toEqual([])
    expect(result.warnings[0]).toContain('Header row not found')
  })

  it('reads the published CSV template into the full menu', () => {
    const csv = fs.readFileSync('docs/menu-sheet-template.csv', 'utf8')
    const { items, warnings } = parseSheetCsv(csv)
    expect(warnings).toEqual([])
    expect(items).toHaveLength(164)
    expect(new Set(items.map((i) => i.category)).size).toBe(21)
    expect(items.every((i) => i.description.length > 0)).toBe(true)
    expect(items.filter((i) => i.isVisible)).toHaveLength(163)
    expect(items.filter((i) => !i.isVisible).map((i) => i.name)).toEqual(['Mineral Water'])
    // Sort order is grouped per category, 10, 20, 30 ...
    for (const cat of new Set(items.map((i) => i.category))) {
      const orders = items.filter((i) => i.category === cat).map((i) => i.sortOrder)
      expect(orders[0]).toBe(10)
      expect(orders).toEqual([...orders].sort((a, b) => a - b))
    }
  })

  it('ships an editable local spreadsheet in menu/menu.csv', () => {
    // Not compared byte-for-byte with the template: this file is meant to be
    // edited by the owner (Excel / Google Sheets) between pushes.
    const local = fs.readFileSync('menu/menu.csv', 'utf8')
    const { items } = parseSheetCsv(local)
    expect(items.length).toBeGreaterThan(0)
    expect(items.some((i) => i.isVisible)).toBe(true)
  })
})
