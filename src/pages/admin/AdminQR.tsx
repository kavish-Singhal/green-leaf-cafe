import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
/** Printable table QR codes. Base URL is configurable from Settings. */
export function AdminQR() {
  const [count, setCount] = useState(10)
  const [base, setBase] = useState('')
  const [qrs, setQrs] = useState<{ n: number; url: string; data: string }[]>([])
  useEffect(() => { setBase(window.location.origin + '/') }, [])

  async function generate() {
    const out = []
    for (let n = 1; n <= count; n++) {
      const url = `${base}?table=${n}`
      out.push({ n, url, data: await QRCode.toDataURL(url, { width: 320, margin: 1 }) })
    }
    setQrs(out)
  }

  return (
    <div>
      <div className="flex gap-2 items-end mb-4">
        <label className="text-sm">Tables <input type="number" min={1} max={100} value={count} onChange={(e) => setCount(Number(e.target.value))} className="border rounded p-2 w-24 ml-2" /></label>
        <label className="text-sm flex-1">Base URL <input value={base} onChange={(e) => setBase(e.target.value)} className="border rounded p-2 w-full mt-1" /></label>
        <button onClick={generate} className="bg-[#1f4429] text-white rounded-lg px-4 py-2 text-sm">Generate</button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        {qrs.map((q) => <div key={q.n} className="bg-white border rounded-xl p-3 text-center break-inside-avoid">
          <img src={q.data} alt={`QR for table ${q.n}`} className="w-full" />
          <b className="block mt-2">Table {q.n}</b>
          <span className="text-[10px] break-all">{q.url}</span>
        </div>)}
      </div>
      {qrs.length > 0 && <button onClick={() => window.print()} className="mt-4 bg-[#1f4429] text-white rounded-lg px-4 py-2 text-sm print:hidden">Print</button>}
    </div>
  )
}
