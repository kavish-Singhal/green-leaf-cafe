import { useEffect, useState } from 'react'
import { getSettings, type BusinessSettings } from '../../lib/api'
import { supabase } from '../../lib/supabase'

export function AdminSettings() {
  const [s, setS] = useState<BusinessSettings | null>(null)
  const [saved, setSaved] = useState('')
  useEffect(() => { getSettings().then(setS) }, [])
  if (!s) return <div>Loading...</div>
  const settings = s
  const patch = (key: keyof BusinessSettings, value: unknown) => setS((prev) => prev ? { ...prev, [key]: value } as BusinessSettings : prev)
  async function save() {
    const { error } = await supabase.from('business_settings').update({
      name: settings.name, tagline: settings.tagline, address: settings.address, phone: settings.phone, opening_hours: settings.opening_hours,
      maps_link: settings.maps_link, latitude: settings.latitude, longitude: settings.longitude, cuisine: settings.cuisine,
      tax_percent: settings.tax_percent, service_charge_percent: settings.service_charge_percent,
      accepting_orders: settings.accepting_orders, online_payments_enabled: settings.online_payments_enabled,
    }).eq('id', 1)
    setSaved(error ? error.message : 'Saved')
  }
  return (
    <div className="bg-white border rounded-xl p-4 space-y-3 text-sm">
      {([['name','Name'],['tagline','Tagline'],['address','Address'],['phone','Phone'],['maps_link','Maps link'],['cuisine','Cuisine / type']] as const).map(([k, label]) =>
        <label key={k} className="block">{label}<input value={String((s as any)[k] ?? '')} onChange={(e) => patch(k, e.target.value)} className="w-full border rounded p-2 mt-1" /></label>)}
      <label className="flex items-center gap-2"><input type="checkbox" checked={s.accepting_orders} onChange={(e) => patch('accepting_orders', e.target.checked)} /> Accepting orders</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={s.online_payments_enabled} onChange={(e) => patch('online_payments_enabled', e.target.checked)} /> Online payments enabled (future flag — do NOT enable yet)</label>
      <div className="grid grid-cols-2 gap-3">
        <label>Tax %<input type="number" min={0} step="0.01" value={s.tax_percent} onChange={(e) => patch('tax_percent', Number(e.target.value))} className="w-full border rounded p-2" /></label>
        <label>Service charge %<input type="number" min={0} step="0.01" value={s.service_charge_percent} onChange={(e) => patch('service_charge_percent', Number(e.target.value))} className="w-full border rounded p-2" /></label>
      </div>
      <p className="text-xs text-neutral-500">Opening hours are stored as JSON. Edit in the SQL seed/table if needed; hours are currently the same every day (11:30 AM – 9:30 PM).</p>
      {saved && <p className="text-green-700">{saved}</p>}
      <button onClick={save} className="bg-[#1f4429] text-white rounded-lg px-4 py-2">Save settings</button>
    </div>
  )
}
