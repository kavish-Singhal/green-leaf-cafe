// Generates docs/menu-sheet-template.csv from src/data/seed.ts.
// Import it into Google Sheets (File > Import > Upload) and publish the tab
// to the web as CSV, or paste its contents into a new sheet.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Node 22.18+/24+ can import the TypeScript seed file directly (types are stripped).
const { menuSeed: data } = await import(pathToFileURL(path.join(root, 'src/data/seed.ts')).href)

const HEADER = ['Category', 'Item', 'Price', 'Description', 'Photo URL', 'Veg', 'Sold out', 'Visible', 'Sort order']
const cell = (v) => {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const rows = [HEADER]
for (const c of data) {
  let order = 0
  for (const it of c.items) {
    order += 10
    rows.push([
      c.name,
      it.name,
      it.price,
      it.description || '',
      '',
      it.is_veg === true ? 'yes' : it.is_veg === false ? 'no' : '',
      'no',
      it.price > 0 ? 'yes' : 'no',
      order,
    ])
  }
}

fs.mkdirSync(path.join(root, 'docs'), { recursive: true })
const csvText = rows.map((r) => r.map(cell).join(',')).join('\n') + '\n'
fs.writeFileSync(path.join(root, 'docs/menu-sheet-template.csv'), csvText)
// Working copy in the project folder, edited locally (Excel / Google Sheets
// import) and pushed with `npm run menu:push`. Never overwrite edits silently:
// only create it when missing, or when --force is passed.
const localCsv = path.join(root, 'menu/menu.csv')
if (!fs.existsSync(localCsv) || process.argv.includes('--force')) {
  fs.mkdirSync(path.join(root, 'menu'), { recursive: true })
  fs.writeFileSync(localCsv, csvText)
  console.log(`wrote menu/menu.csv (${rows.length - 1} items + header)`)
} else {
  console.log('kept existing menu/menu.csv (pass --force to overwrite it)')
}
console.log(`wrote docs/menu-sheet-template.csv (${rows.length - 1} items + header)`)
