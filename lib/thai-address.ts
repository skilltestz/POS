export interface ThaiEntry {
  district: string  // ตำบล/แขวง
  amphoe: string    // อำเภอ/เขต
  province: string  // จังหวัด
  zipcode: number
}

interface RawEntry { d: string; a: string; p: string; z: number }

let cache: ThaiEntry[] | null = null
let pending: Promise<ThaiEntry[]> | null = null

export function loadThaiAddressData(): Promise<ThaiEntry[]> {
  if (cache) return Promise.resolve(cache)
  if (pending) return pending
  pending = fetch('/thai-address.json')
    .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
    .then((raw: RawEntry[]) => {
      cache = raw.map(e => ({ district: e.d, amphoe: e.a, province: e.p, zipcode: e.z }))
      return cache
    })
    .catch(err => { console.error('[thai-address]', err); pending = null; return [] })
  return pending
}

export function getAmphoeByZip(data: ThaiEntry[], zip: string): string[] {
  if (!data.length) return []
  const z = parseInt(zip, 10)
  return [...new Set(data.filter(e => e.zipcode === z).map(e => e.amphoe))].sort()
}

export function getEntriesByZipAmphoe(data: ThaiEntry[], zip: string, amphoe: string): ThaiEntry[] {
  const z = parseInt(zip, 10)
  return data.filter(e => e.zipcode === z && e.amphoe === amphoe)
}
