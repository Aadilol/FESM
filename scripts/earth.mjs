// Build a 0.1-degree country lookup grid from Natural Earth 1:50m polygons.
import { writeFileSync, readFileSync } from 'node:fs'
const response = await fetch(
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson',
)
if (!response.ok) throw Error('Map download failed')
const data = await response.json()
const countries = JSON.parse(readFileSync('src/land.json')).countries
const all = [
  ...countries,
  { code: 'HK' },
  { code: 'MO' },
  ...JSON.parse(readFileSync('src/islands.json')),
]
const cells = new Uint8Array(3600 * 1800)
for (const { properties: p, geometry: g } of data.features) {
  const id = all.findIndex((c) => c.code === p.ISO_A2_EH && (c.code !== '-99' || c.name === p.NAME_LONG))
  if (id < 1) continue
  for (const polygon of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) {
    for (let y = 0; y < 1800; y++) {
      const lat = 89.95 - y / 10
      const xs = []
      for (const ring of polygon)
        for (let i = 1; i < ring.length; i++) {
          const [x1, y1] = ring[i - 1],
            [x2, y2] = ring[i]
          if (y1 > lat !== y2 > lat)
            xs.push(Math.ceil(1799.5 + 10 * (x1 + ((x2 - x1) * (lat - y1)) / (y2 - y1))))
        }
      xs.sort((a, b) => a - b)
      for (let j = 0; j < xs.length; j += 2) cells.fill(id, y * 3600 + xs[j], y * 3600 + xs[j + 1])
    }
  }
}
if (countries.length < 170) throw Error('Missing map data')
const runs = []
for (let i = 0; i < cells.length;) {
  const start = i,
    id = cells[i++]
  while (cells[i] === id) i++
  runs.push(i - start, id)
}
if (runs.length < 50000) throw Error('Incomplete map')
writeFileSync('src/land.json', JSON.stringify({ countries, runs, resolution: 10 }))
