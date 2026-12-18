import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { MenuCategory, MenuItem } from '../../lib/api'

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

export function AdminMenu() {
  const [cats, setCats] = useState<MenuCategory[]>([])
  const [items, setItems] = useState<MenuItem[]>([])
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  async function load() {
    const [c, i] = await Promise.all([
      supabase.from('menu_categories').select('*').order('sort_order'),
      supabase.from('menu_items').select('*').order('category_id').order('sort_order'),
    ])
    setCats(c.data ?? []); setItems(i.data ?? [])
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
    const price = Number(prompt('Price in ₹?'))
    if (!Number.isFinite(price) || price < 0) return alert('Invalid price')
    const { error } = await supabase.from('menu_items').insert({ category_id: cid, name: itemName, price_inr: price })
    if (error) setError(error.message); else load()
  }
  async function patchItem(id: string, values: Partial<MenuItem>) {
    const { error } = await supabase.from('menu_items').update(values).eq('id', id)
    if (error) setError(error.message); else load()
  }
  async function uploadPhoto(id: string, file: File) {
    const blob = await compressImage(file)
    const path = `${id}-${Date.now()}.webp`
    const up = await supabase.storage.from('menu-images').upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000' })
    if (up.error) return setError(up.error.message)
    const url = supabase.storage.from('menu-images').getPublicUrl(path).data.publicUrl
    await patchItem(id, { photo_url: url })
  }

  return (
    <div>
      {error && <p className="text-red-600 text-sm mb-3">{error}</p>}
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
          {items.filter((i) => i.category_id === c.id).map((i) => <div key={i.id} className="bg-white border rounded-lg p-3 text-sm">
            <div className="flex justify-between gap-2">
              <span className="font-medium">{i.name}</span>
              <input type="number" step="1" value={Number(i.price_inr)} onChange={(e) => patchItem(i.id, { price_inr: Number(e.target.value) })} className="w-20 border rounded p-1 text-right" />
            </div>
            <div className="flex flex-wrap gap-3 mt-2 text-xs">
              <label><input type="checkbox" checked={i.is_visible} onChange={(e) => patchItem(i.id, { is_visible: e.target.checked })} /> Visible</label>
              <label><input type="checkbox" checked={i.is_sold_out} onChange={(e) => patchItem(i.id, { is_sold_out: e.target.checked })} /> Sold out</label>
              <label className="flex items-center gap-1">Photo <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && uploadPhoto(i.id, e.target.files[0])} className="w-40" /></label>
              <button className="text-red-600" onClick={() => { if (confirm(`Delete ${i.name}?`)) supabase.from('menu_items').delete().eq('id', i.id).then(load) }}>Delete</button>
            </div>
            {i.photo_url && <img src={i.photo_url} alt="" className="w-16 h-16 object-cover rounded mt-2" loading="lazy" />}
          </div>)}
        </div>
      </section>)}
    </div>
  )
}
