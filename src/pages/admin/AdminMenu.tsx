import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import {
  getMenuSyncConfig,
  runMenuSync,
  saveMenuSyncConfig,
  type MenuCategory,
  type MenuItem,
  type MenuSyncConfig,
} from '../../lib/api'
import { syncMenuDirect } from '../../lib/menuSync'

/** Browser-side image compression: WebP, max width 800px, quality 0.7. */
async function compressImage(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file)
  const img = new Image()
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = rej; img.src = url })
  const scale = Math.min(1, 800 / img.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  URL.revokeObjectURL(url)
  return new Promise((res) => canvas.toBlob((b) => res(b!), 'image/webp', 0.7))
}

/** One menu item row: inline price + description editing, flags, photo, delete. */
function ItemRow({ item, onPatch, onPhoto, onDelete }: {
  item: MenuItem
  onPatch: (values: Partial<MenuItem>) => void
  onPhoto: (file: File) => void
  onDelete: () => void
}) {
  // Remounted by the parent (key includes price + description) whenever the
  // saved values change — e.g. after a Sheet sync — so no syncing effects here.
  const [price, setPrice] = useState(String(Number(item.price_inr)))
  const [description, setDescription] = useState(item.description ?? '')

  function commitPrice() {
    const text = price.trim()
    const v = Number(text)
    if (!text || !Number.isFinite(v) || v < 0) { setPrice(String(Number(item.price_inr))); return }
    if (v !== Number(item.price_inr)) onPatch({ price_inr: v })
  }
  function commitDescription() {
    const v = description.trim()
    if (v !== (item.description ?? '')) onPatch({ description: v || null })
  }

  return (
    <div className="bg-white border rounded-lg p-3 text-sm">
      <div className="flex justify-between items-center gap-2">
        <span className="font-medium">{item.name}</span>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-neutral-500">₹</span>
          <input
            type="number"
            step="1"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            onBlur={commitPrice}
            aria-label={`Price for ${item.name}`}
            className="w-20 border rounded p-1 text-right"
          />
        </div>
      </div>
      <label className="block text-[11px] text-neutral-500 mt-2 mb-1">Description (shown in the dish popup)</label>
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        onBlur={commitDescription}
        placeholder="Describe the dish for customers..."
        rows={2}
        maxLength={600}
        className="w-full border rounded-lg p-2 text-xs"
      />
      <div className="flex flex-wrap gap-3 mt-2 text-xs items-center">
        <label className="flex items-center gap-1">Marker
          <select
            value={item.is_veg === null ? '' : item.is_veg ? 'veg' : 'nonveg'}
            onChange={(e) => onPatch({ is_veg: e.target.value === '' ? null : e.target.value === 'veg' })}
            className="border rounded p-1"
          >
            <option value="">None</option>
            <option value="veg">Veg</option>
            <option value="nonveg">Non-veg</option>
          </select>
        </label>
        <label><input type="checkbox" checked={item.is_visible} onChange={(e) => onPatch({ is_visible: e.target.checked })} /> Visible</label>
        <label><input type="checkbox" checked={item.is_sold_out} onChange={(e) => onPatch({ is_sold_out: e.target.checked })} /> Sold out</label>
        <label className="flex items-center gap-1">Photo <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && onPhoto(e.target.files[0])} className="w-36" /></label>
        <button className="text-red-600" onClick={onDelete}>Delete</button>
      </div>
      {item.photo_url && <img src={item.photo_url} alt="" className="w-16 h-16 object-cover rounded mt-2" loading="lazy" />}
    </div>
  )
}

export function AdminMenu() {
  const [cats, setCats] = useState<MenuCategory[]>([])
  const [items, setItems] = useState<MenuItem[]>([])
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  // Google Sheet sync
  const [syncConfig, setSyncConfig] = useState<MenuSyncConfig | null>(null)
  const [syncUrl, setSyncUrl] = useState('')
  const [hideMissing, setHideMissing] = useState(false)
  const [savingSync, setSavingSync] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [syncNote, setSyncNote] = useState('')
  const [syncWarnings, setSyncWarnings] = useState<string[]>([])

  async function load() {
    const [c, i, cfg] = await Promise.all([
      supabase.from('menu_categories').select('*').order('sort_order'),
      supabase.from('menu_items').select('*').order('category_id').order('sort_order'),
      getMenuSyncConfig().catch(() => null),
    ])
    setCats(c.data ?? []); setItems(i.data ?? [])
    if (cfg) {
      setSyncConfig(cfg)
      setSyncUrl(cfg.published_csv_url ?? '')
      setHideMissing(cfg.hide_missing)
    }
  }
  useEffect(() => { load() }, [])

  async function addCategory() {
    if (!name.trim()) return
    const { error } = await supabase.from('menu_categories').insert({ name: name.trim(), sort_order: cats.length * 10 + 10 })
    if (error) setError(error.message); else { setName(''); load() }
  }
  async function addItem(cid: string) {
    const itemName = prompt('Item name?')
    if (!itemName) return
    const rawPrice = prompt('Price in ₹?')
    if (rawPrice === null) return
    const price = Number(rawPrice)
    if (!Number.isFinite(price) || price < 0) return alert('Invalid price')
    const description = prompt('Description (optional, shown in the dish popup)') || ''
    const { error } = await supabase.from('menu_items').insert({
      category_id: cid,
      name: itemName,
      price_inr: price,
      description: description.trim() || null,
      is_visible: price > 0,
    })
    if (error) setError(error.message); else load()
  }
  async function patchItem(id: string, values: Partial<MenuItem>) {
    setError('')
    const { error } = await supabase.from('menu_items').update(values).eq('id', id)
    if (error) setError(error.message); else load()
  }
  async function uploadPhoto(id: string, file: File) {
    setError('')
    const blob = await compressImage(file)
    const path = `${id}-${Date.now()}.webp`
    const up = await supabase.storage.from('menu-images').upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000' })
    if (up.error) return setError(up.error.message)
    const url = supabase.storage.from('menu-images').getPublicUrl(path).data.publicUrl
    await patchItem(id, { photo_url: url })
  }

  async function saveSync() {
    setSavingSync(true); setError(''); setSyncNote('')
    try {
      await saveMenuSyncConfig({ published_csv_url: syncUrl.trim() || null, hide_missing: hideMissing })
      setSyncNote('Saved.')
      await load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSavingSync(false)
    }
  }

  async function syncNow() {
    setSyncing(true); setError(''); setSyncNote(''); setSyncWarnings([])
    try {
      // Save the checkbox first so the sync uses exactly what is on screen.
      await saveMenuSyncConfig({ published_csv_url: syncUrl.trim() || null, hide_missing: hideMissing })
      const result = await runMenuSync(hideMissing ? 'replace' : 'merge')
      setSyncNote(result.message)
      setSyncWarnings(result.warnings)
      await load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSyncing(false)
    }
  }

  /**
   * Pushes a CSV saved from Excel / the local menu/menu.csv file straight into
   * Supabase with the owner's session. Works as soon as the site is deployed —
   * no published link, Edge Function, secret or extra migration needed.
   */
  async function pushCsvFile(file: File) {
    setUploading(true); setError(''); setSyncNote(''); setSyncWarnings([])
    try {
      const buf = await file.arrayBuffer()
      const bytes = new Uint8Array(buf)
      if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
        throw new Error(`${file.name} is an Excel .xlsx file. In Excel choose File → Save As → "CSV UTF-8 (Comma delimited) (*.csv)", then upload that file.`)
      }
      const csv = new TextDecoder('utf-8').decode(buf)
      const result = await syncMenuDirect(csv, { hideMissing })
      setSyncNote(`${file.name}: ${result.message}`)
      setSyncWarnings(result.warnings)
      await load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setUploading(false)
    }
  }

  const lastSync = syncConfig?.last_synced_at ? new Date(syncConfig.last_synced_at).toLocaleString() : 'Never'

  return (
    <div>
      {error && <p className="text-red-600 text-sm mb-3 break-words">{error}</p>}

      {/* Google Sheet sync */}
      <section className="bg-white border border-[#e6ddc9] rounded-xl p-4 mb-5">
        <h2 className="font-bold">Menu sync (Google Sheet or local file)</h2>
        <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
          Keep the menu in a Google Sheet with columns <b>Category, Item, Price, Description, Photo URL, Veg, Sold out, Visible, Sort order</b>.
          Publish it (File → Share → Publish to web → CSV) and paste that link below, or push a CSV file saved from
          <code className="mx-1">menu/menu.csv</code> in the project folder. The customer menu updates live.
          Full guide: <code>docs/GOOGLE_SHEET_MENU.md</code>.
        </p>
        <label className="block text-xs font-medium mt-3 mb-1" htmlFor="sync-url">Published CSV link</label>
        <input
          id="sync-url"
          value={syncUrl}
          onChange={(e) => setSyncUrl(e.target.value)}
          placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"
          className="w-full border rounded-lg p-2 text-sm"
        />
        <label className="flex items-center gap-2 text-sm mt-3">
          <input type="checkbox" checked={hideMissing} onChange={(e) => setHideMissing(e.target.checked)} />
          Hide dishes that are removed from the sheet
        </label>
        <p className="text-[11px] text-neutral-500 mt-1">Dishes are hidden, never deleted, so past orders stay intact.</p>
        <div className="flex flex-wrap gap-2 mt-3">
          <button onClick={saveSync} disabled={savingSync} className="border border-[#1f4429] text-[#1f4429] rounded-lg px-3 py-2 text-sm disabled:opacity-50">
            {savingSync ? 'Saving...' : 'Save link'}
          </button>
          <button onClick={syncNow} disabled={syncing} className="bg-[#1f4429] text-white rounded-lg px-3 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50">
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Syncing...' : 'Sync now'}
          </button>
        </div>
        <label className="block text-xs font-medium mt-3 mb-1" htmlFor="sync-file">Or push a CSV file from this device</label>
        <input
          id="sync-file"
          type="file"
          accept=".csv,text/csv"
          disabled={uploading}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) pushCsvFile(f); e.target.value = '' }}
          className="w-full text-xs"
        />
        <p className="text-[11px] text-neutral-500 mt-1">
          {uploading ? 'Pushing file...' : 'Edit menu/menu.csv in Excel or any spreadsheet app, save as CSV UTF-8, then choose it here. This works right away with your owner login — no link, secret or extra setup needed.'}
        </p>
        <p className="text-[11px] text-neutral-500 mt-1">
          Pushing a file updates the live menu directly. <b>Save link</b> / <b>Sync now</b> pull a published Google Sheet link; for automatic sync on edits, install the Apps Script from <code>docs/GOOGLE_SHEET_MENU.md</code>.
        </p>
        <div className="text-xs text-neutral-600 mt-3 space-y-0.5">
          <div>Last sync: <b>{lastSync}</b>{syncConfig?.last_status ? ` · ${syncConfig.last_status === 'ok' ? 'success' : 'failed'}` : ''}</div>
          {syncConfig?.last_message && <div>{syncConfig.last_message}</div>}
          {syncNote && <div className="text-[#1f4429] font-medium">{syncNote}</div>}
          {syncWarnings.length > 0 && (
            <details className="mt-1">
              <summary className="cursor-pointer text-amber-700">{syncWarnings.length} sheet warning(s)</summary>
              <ul className="list-disc pl-4 mt-1 space-y-0.5">
                {syncWarnings.map((w, idx) => <li key={idx}>{w}</li>)}
              </ul>
            </details>
          )}
        </div>
      </section>

      <div className="flex gap-2 mb-4">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name" className="border rounded-lg p-2 flex-1 text-sm" />
        <button onClick={addCategory} className="bg-[#1f4429] text-white rounded-lg px-3 text-sm">Add</button>
      </div>
      {cats.map((c) => <section key={c.id} className="mb-5">
        <div className="flex justify-between items-center mb-2">
          <h2 className="font-bold">{c.name}</h2>
          <div className="flex gap-2 text-xs">
            <button className="underline" onClick={() => supabase.from('menu_categories').update({ is_visible: !c.is_visible }).eq('id', c.id).then(load)}>{c.is_visible ? 'Hide' : 'Show'}</button>
            <button className="underline" onClick={() => addItem(c.id)}>Add item</button>
          </div>
        </div>
        <div className="space-y-2">
          {items.filter((i) => i.category_id === c.id).map((i) => (
            <ItemRow
              key={`${i.id}|${i.price_inr}|${i.description ?? ''}`}
              item={i}
              onPatch={(values) => patchItem(i.id, values)}
              onPhoto={(file) => uploadPhoto(i.id, file)}
              onDelete={() => { if (confirm(`Delete ${i.name}?`)) supabase.from('menu_items').delete().eq('id', i.id).then(load) }}
            />
          ))}
        </div>
      </section>)}
    </div>
  )
}
