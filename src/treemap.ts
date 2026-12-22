import type { Cluster } from './topics.ts'
import { clamp } from './geometry.ts'
export function tree(
  items: Cluster[],
  x: number,
  y: number,
  w: number,
  h: number,
  min: number,
): { item: Cluster; x: number; y: number; w: number; h: number }[] {
  if (items.length < 2) return items.map((item) => ({ item, x, y, w, h }))
  const sum = items.reduce((a, t) => a + Math.sqrt(t.count), 0)
  let n = 0,
    k = 0
  while (n < sum / 2 && k < items.length - 1) n += Math.sqrt(items[k++].count)
  // Reserve enough whole cells for every remaining 40px target plus its gutter.
  const wide = w > h
  const size = wide ? w : h
  const across = Math.max(1, Math.floor((wide ? h : w) / min))
  const slots = Math.floor(size / min)
  if (Math.ceil(k / across) + Math.ceil((items.length - k) / across) > slots) {
    k = clamp(Math.round(k / across), 1, slots - 1) * across
    n = items.slice(0, k).reduce((a, t) => a + Math.sqrt(t.count), 0)
  }
  const d = clamp(
    Math.round((size * n) / sum),
    Math.ceil(k / across) * min,
    size - Math.ceil((items.length - k) / across) * min,
  )
  return [
    ...tree(items.slice(0, k), x, y, wide ? d : w, wide ? h : d, min),
    ...tree(items.slice(k), wide ? x + d : x, wide ? y : y + d, wide ? w - d : w, wide ? h : h - d, min),
  ]
}
