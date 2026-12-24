import { globeCoverage, countryAt, landAt, flatRow, unfoldingRow } from './geography.ts'
import { project, sphere, randomSource } from './geometry.ts'
import map from './map.json' with { type: 'json' }
import type { Cluster } from './topics.ts'
import { squares } from './squares.ts'
export const locations = map.coords.map(([a, b]) => sphere(a, b))
// Orient the coastline in each topic's own tangent plane, independent of the camera.
const tangents = map.coords.map(([lon]) => sphere(lon+Math.PI/2,0))
const meridians = map.coords.map(([lon,lat]) => sphere(lon,lat+Math.PI/2))
export function layout(w: number, h: number, zoom: number, focus: boolean) {
  const mobile = w <= 800 || (w <= 1024 && h <= 500),
    c = mobile ? 6 : 8,
    snap = (v: number) => Math.round(v / c) * c
  const cx = snap(w / 2),
    cy = snap(mobile ? h * 0.345 : (h - 24) / 2)
  const radius = snap(
    (mobile ? Math.min(w * 0.47, h * 0.245) : Math.min(352, w * 0.245, (h - 200) / 2)) *
      zoom *
      (focus ? 1.12 : 1),
  )
  return { w, h, mobile, c, cx, cy, radius, snap, flat:false, zoom }
}
export type Layout = ReturnType<typeof layout>
export function paint(
  batch: ReturnType<typeof squares>,
  el: HTMLElement,
  l: Layout,
  clusters: Cluster[],
  yaw: number,
  pitch: number,
  selected: number,
  tick: number,
  bars: number[],
  progress: number,
  topicsView: boolean,
  expanded: boolean,
  paths: boolean,
  projection: number,
  regions?: Map<number, number[][]>,
  earth?: ReadonlyMap<number, readonly unknown[]>,
) {
  const { w, h, c, cx, cy, radius: r, snap, mobile } = l
  const style = getComputedStyle(el),
    color = (name: string) => style.getPropertyValue('--' + name).trim()
  const paper = color('paper'),
    grid = color('grid'),
    ink = color('ink'),
    blue = [4, 3, 2, 1].map((i) => color('blue-' + i))
  const { rect, flush } = batch
  batch.resize(w, h)
  rect(0, 0, w, h, paper)
  const rand = randomSource(37),
    tints = ['a', 'b', 'c'].map((i) => color('grid-tint-' + i))
  for (let i = 0; i < ((w * h) / c / c) * 0.045; i++)
    rect(snap(rand() * w), snap(rand() * h), c, c, tints[(i + Math.floor((tick + i) / 90)) % 3], 0.25)
  for (let x = 0; x < w; x += c) rect(x, 0, 1, h, grid, x % (c * 8) ? 0.44 : 1)
  for (let y = 0; y < h; y += c) rect(0, y, w, 1, grid, y % (c * 8) ? 0.44 : 1)
  regions?.clear()
  const points = project(yaw, pitch, locations)
  const east = project(yaw,pitch,tangents)
  const north = project(yaw,pitch,meridians)
  const peak = Math.log1p(Math.max(...clusters.map(t => t.score), 1))
  const active = clusters.map(t => Math.log1p(t.score) / peak)
  const hits = new Map<number, number>()
  const key = (x: number, y: number) => y * 10000 + x
  if (!topicsView) {
    const half = r / c
    const unfolding = earth && projection > 0 && projection < 1
    const levels = new Uint8Array(256)
    if (earth) for (const [id, items] of earth) levels[id] = Math.min(2,items.length)
    const coverage = earth && !l.flat && !unfolding && half <= 76
      ? globeCoverage(half, pitch, yaw, levels) : undefined
    const cells = clusters.map(() => [] as { x: number; y: number; d: number }[])
    const borders = new Map<number, number>()
    for (let j = Math.max(-half, -cy / c); j < Math.min(half, (h - cy) / c); j++) {
      const yCell = (j+0.5)/half
      const morph = unfolding ? unfoldingRow(yCell, pitch, projection) : undefined
      const row = l.flat && !unfolding ? flatRow(yCell,pitch) : undefined
      if (unfolding ? !morph : l.flat && !row) continue
      for (let i = Math.max(-half, -cx / c); i < Math.min(half, (w - cx) / c); i++) {
        const u = (i + 0.5) / half,
          v = (j + 0.5) / half,
          z2 = 1 - u * u - v * v
        if (morph ? Math.abs(u)>morph.width : row ? Math.abs(u)>row.width : z2 < 0) continue
        const z = l.flat || morph ? 1 : Math.sqrt(z2),
          x = cx + i * c,
          y = cy + j * c
        if (earth) {
          const area = coverage?.(i,j)
          const id = area ? area.id : morph ? morph.sample(u,yaw) : row ? landAt(u*Math.PI/row.width-yaw,row.lat) : countryAt(u, v, z, yaw, pitch)
          borders.set(key(x, y), area && area.land < .5 ? 0 : id)
          if (!id) {
            rect(x, y, c, c, blue[0], 0.34)
            continue
          }
          const count = earth.get(id)?.length ?? 0
          const level = count > 1 ? 3 : count ? 2 : 1
          if (area) {
            // Blend flat cell colors by the fraction of land at each activity level.
            if (area.land < 1) rect(x,y,c,c,blue[0],.34)
            rect(x,y,c,c,blue[1],area.land)
            if (area.covered) rect(x,y,c,c,blue[2],area.covered)
            if (area.busy) rect(x,y,c,c,blue[3],area.busy)
          } else rect(x, y, c, c, blue[level])
          const line = .23 * (area?.land ?? 1)
          rect(x, y, c, 1, paper, line)
          rect(x, y, 1, c, paper, line)
          if (count && (!area || area.land >= .5)) {
            hits.set(key(x, y), id)
            if (regions && !regions.has(id)) regions.set(id, [])
            regions?.get(id)?.push([x, y, Math.min(3, level + 1)])
          }
          continue
        }
        let id = 0,
          best = -2
        for (let n = 0; n < points.length; n++) {
          const p = points[n],
            dot = u * p.x + v * p.y + z * p.z
          if (dot > best) {
            best = dot
            id = n
          }
        }
        const e = east[id], n = north[id]
        const a = u*e.x + v*e.y + z*e.z,
          b = -(u*n.x + v*n.y + z*n.z)
        const coast =
          0.09 * Math.sin(19 * a + id + Math.cos(22 * b)) +
          0.055 * Math.cos(27 * b + 10 * a) +
          0.03 * Math.cos(48 * a - 41 * b)
        const d = Math.sqrt(Math.max(0, 2 - 2 * best)) - coast
        const limit = 0.205 + active[id] * 0.255
        const ocean = el.dataset.dark === 'true' ? 0.21 : 0.85
        rect(x, y, c, c, blue[0], ocean)
        if (z < 0.18) rect(x, y, c, c, blue[1], 0.65)
        if (!clusters[id].count || d > limit) continue
        hits.set(key(x, y), id)
        if (regions && !regions.has(id)) regions.set(id, [])
        if (selected >= 0 && selected !== id) regions?.get(id)?.push([x, y, 1])
        if (selected >= 0 && selected !== id) continue
        cells[id].push({ x, y, d: d / limit })
      }
    }
    for (const [id, list] of cells.entries()) {
      const t = clusters[id],
        history = t.history
      const ages = history
        .flatMap((n, i) => Array(Math.min(n, list.length)).fill(23 - i) as number[])
        .reverse()
      // Use surface area, not a rank among currently visible cells. The age
      // bands then stay attached to the topic as it rounds the limb.
      const radius = half * (.205 + active[id]*.255)
      list.forEach(({ x, y, d }) => {
        const age = ages[Math.floor(Math.PI * (Math.max(0,d)*radius)**2)]
        const intensity = active[id] * 1.75 + 2.25 - d * 2.25
        let level = Math.max(0, Math.min(3, Math.floor(intensity)))
        if (age != null) level = age < 1 ? 3 : age < 6 ? 2 : age < 12 ? 1 : 0
        regions?.get(id)?.push([x, y, Math.min(3, level + 1)])
        if (level === 0 && d > 0.85) {
          rect(x, y, c, c, blue[1])
          rect(x + 1, y + 1, c - 2, c - 2, paper)
          return
        }
        rect(x, y, c, c, blue[level])
        rect(x, y, c, 1, paper, 0.23)
        rect(x, y, 1, c, paper, 0.23)
      })
    }
    if (earth)
      for (const [k, id] of borders) {
        const x = k % 10000,
          y = Math.floor(k / 10000)
        const left = borders.get(k - c),
          above = borders.get(k - c * 10000)
        const strength = l.zoom >= 4 ? 0.58 : l.zoom >= 1.6 ? 0.36 : 0.12
        if (left !== undefined && left !== id) rect(x, y, 1, c, ink, left && id ? strength : 0.32)
        if (above !== undefined && above !== id) rect(x, y, c, 1, ink, above && id ? strength : 0.32)
      }
    if (!l.flat && !unfolding) for (let j = -half; j < half; j++) {
      const span = Math.round(Math.sqrt(half * half - (j + 0.5) ** 2)) * c
      for (const sign of [-1, 1]) {
        rect(cx + sign * span, cy + j * c, 1, c, ink, 0.7)
        rect(cx + j * c, cy + sign * span, c, 1, ink, 0.7)
      }
    }
    if (!earth && paths && selected < 0) {
      for (const [i, p] of points.entries()) {
        if (p.z < 0.35 || !clusters[i].history[23]) continue
        const other = points.findIndex(
          (q, j) => j > i && q.z > 0.35 && clusters[j].history[23] && map.affinity[i][j] > 0.32,
        )
        if (other < 0) continue
        const q = points[other],
          dx = Math.round((q.x - p.x) * half),
          dy = Math.round((q.y - p.y) * half),
          len = Math.max(Math.abs(dx), Math.abs(dy))
        for (let k = 0; k < 4; k++) {
          const step = ((tick + i * 13) % (len + 38)) - k
          if (step < 0 || step >= len) continue
          rect(
            cx + snap(p.x * r) + c * Math.sign(dx) * Math.min(Math.abs(dx), step),
            cy + snap(p.y * r) + c * Math.sign(dy) * Math.min(Math.abs(dy), step),
            c,
            c,
            k ? blue[3 - k] : ink,
          )
        }
      }
    }
  }
  const chart = el.querySelector('.chart')!.getBoundingClientRect()
  const bottom = snap(chart.bottom) - c,
    cols = Math.floor(chart.width / c),
    max = Math.max(...bars, 1)
  const bar = el.querySelector('footer')!.getBoundingClientRect()
  rect(0, bar.top, w, bar.height, paper)
  rect(0, bar.top, w, 1, grid)
  for (let i = 0; i < cols; i++) {
    const v = bars[Math.round((i * (bars.length - 1)) / Math.max(1, cols - 1))] ?? 0
    if (v < 0) {
      rect(snap(chart.left) + i * c, bottom + (i % 2 ? 2 : 0), c - 1, 2, color('ink-2'))
      continue
    }
    const height = v === 0 ? 0 : Math.ceil(Math.sqrt(v / max) * 5)
    for (let j = 0; j < height; j++)
      rect(
        snap(chart.left) + i * c,
        bottom - j * c,
        c - 1,
        c - 1,
        i / cols > progress ? blue[1] : blue[3],
      )
  }
  flush()
  return (x: number, y: number) => hits.get(key(Math.floor(x / c) * c, Math.floor(y / c) * c))
}
