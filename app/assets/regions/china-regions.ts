import data from './china-regions.json'

type Region = { code: string; name: string }

const names: Record<string, string> = data
const children = new Map<string, Region[]>()
const codesByName = new Map<string, string>()

function parentCode(code: string) {
  if (!code || code.endsWith('0000')) return ''
  const city = code.slice(0, 4) + '00'
  return city !== code && names[city] ? city : code.slice(0, 2) + '0000'
}

for (const [code, name] of Object.entries(names)) {
  const parent = parentCode(code)
  const group = children.get(parent) ?? []
  group.push({ code, name })
  children.set(parent, group)
  const path = locationName(code)
  codesByName.set(path, code)
  codesByName.set(path.replaceAll(' ', ''), code)
}

export const provinces = children.get('') ?? []

export function cities(province: string) {
  return province ? (children.get(province) ?? []).filter(region => region.code.endsWith('00')) : []
}

export function counties(parent: string) {
  return parent ? (children.get(parent) ?? []).filter(region => !region.code.endsWith('00')) : []
}

export function locationName(code: string) {
  if (!Object.hasOwn(names, code)) return ''
  const parent = parentCode(code)
  return [names[parentCode(parent)], names[parent], names[code]].filter(Boolean).join(' ')
}

export function splitLocation(location: string) {
  // Old records use spaces between administrative levels. Only split a
  // specific address after a complete, known region followed by a space.
  const exact = codesByName.get(location)
  if (exact) return { code: exact, detail: '' }
  const separator = location.indexOf(' ')
  const code = separator > 0 && codesByName.get(location.slice(0, separator))
  return code ? { code, detail: location.slice(separator + 1) } : { code: '', detail: location }
}

export function selectionForCode(code: string) {
  if (!code) return { province: '', city: '', county: '' }
  const province = code.slice(0, 2) + '0000'
  const isCounty = !code.endsWith('00')
  const city = isCounty ? parentCode(code) : code
  return { province, city: city === province ? '' : city, county: isCounty ? code : '' }
}
