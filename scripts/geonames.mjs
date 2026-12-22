// Derived from GeoNames cities15000 (CC BY 4.0). Keep country matches only.
import { runtime } from '../server/runtime.ts'
import { execFileSync } from 'node:child_process'
import { writeFileSync, existsSync, mkdirSync } from 'node:fs'
const file = runtime.directory + '/cities15000.zip'
if (!existsSync(file) || process.argv.includes('--update')) {
  mkdirSync(runtime.directory, { recursive: true })
  const r = await fetch('https://download.geonames.org/export/dump/cities15000.zip')
  if (!r.ok) throw Error('GeoNames download failed')
  writeFileSync(file, Buffer.from(await r.arrayBuffer()))
}
const rows = execFileSync('tar', ['-xOf', file, 'cities15000.txt'], {
  maxBuffer: 40000000,
  encoding: 'utf8',
}).split('\n')
// Anchor small island countries omitted by the low-resolution land polygons.
const islands = new Set('MT BH BB DM GD KN LC VC MV WS TO NR FM MH PW KI TV SC MU CV KM ST'.split(' '))
const anchors = []
const display = new Intl.DisplayNames('en', { type: 'region' })
const positions = new Map()
const names = new Map()
for (const row of rows) {
  const f = row.split('\t')
  if (!f[8]) continue
  if (f[7] === 'PPLC' && islands.delete(f[8])) {
    anchors.push({ code: f[8], name: display.of(f[8]), lon: Number(f[5]), lat: Number(f[4]) })
  }
  for (const name of new Set([f[1], f[2]])) {
    const n = name.toLowerCase()
    if (n.length < 4 || n === 'constructor') continue
    if (!positions.has(n) || positions.get(n).pop < Number(f[14]))
      positions.set(n, { pop: Number(f[14]), point: [Number(f[5]), Number(f[4])] })
    const prev = names.get(n)
    const major = f[7] === 'PPLC' || Number(f[14]) >= 250000
    if (prev && prev.code !== f[8]) names.set(n, { code: '', major: false })
    else names.set(n, { code: f[8], major: major || !!prev?.major })
  }
}
const index = Object.fromEntries(
  [...names].filter(([, p]) => p.code).map(([n, p]) => [n, p.major ? p.code : p.code.toLowerCase()]),
)
if (Object.keys(index).length < 15000) throw Error('Incomplete city index')
if (islands.size) throw Error('Missing capital coordinates')
writeFileSync('src/islands.json', JSON.stringify(anchors.sort((a, b) => a.code.localeCompare(b.code))))
writeFileSync('server/cities.json', JSON.stringify(index))
console.log(Object.keys(index).length, 'city names')
writeFileSync(
  'server/city-points.json',
  JSON.stringify(Object.keys(index).map((n) => [n, ...positions.get(n).point])),
)
