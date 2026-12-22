import { topics, type Conversation } from './topics.ts'

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
export const nearestAngle = (from: number, to: number) =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from))

export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function sphere(lon: number, lat: number) {
  return { x: Math.sin(lon) * Math.cos(lat), y: Math.sin(lat), z: Math.cos(lon) * Math.cos(lat) }
}

export const centers = topics.map(({ lon, lat }) => sphere(lon, lat))

export function discoveryPosition(group: Conversation) {
  const center = topics[group.anchor]
  const angle = (parseInt(group.key.slice(0, 4), 16) / 65536) * 2 * Math.PI
  const lat = center.lat + 0.24 * Math.sin(angle)
  const lon = center.lon + (0.24 * Math.cos(angle)) / Math.cos(center.lat)
  return { lat, lon }
}

export function project(yaw: number, pitch: number, locations = centers) {
  const a = Math.cos(yaw),
    b = Math.sin(yaw),
    c = Math.cos(pitch),
    d = Math.sin(pitch)
  return locations.map(({ x, y, z }) => {
    const depth = z * a - x * b
    return { x: x * a + z * b, y: depth * d - y * c, z: depth * c + y * d }
  })
}

export type Positions = ReturnType<typeof project>

export function matchCards(points: Positions, previous: number[], zoom = 1, intensity?: number[]) {
  const scale = Math.max(1, zoom)
  const used = new Set<number>()
  return [
    [-0.55, -0.46],
    [0.55, -0.38],
    [-0.56, 0.38],
    [0.54, 0.5],
  ].map(([x, y], slot) => {
    let best = -1,
      cost = Infinity
    points.forEach((p, i) => {
      if (p.z < 0.13 || used.has(i) || intensity?.[i] === 0) return
      const score =
        (p.x * scale - x) ** 2 +
        (p.y * scale - y) ** 2 -
        (intensity?.[i] ?? 0) * 0.08 -
        (i === previous[slot] ? 0.1 : 0)
      if (score < cost) {
        best = i
        cost = score
      }
    })
    if (best >= 0) used.add(best)
    return best
  })
}

const random = randomSource(734)
const lattice = Float32Array.from({ length: 65536 }, () => random() * 2 - 1)
function smooth(t: number) {
  return t * t * (3 - 2 * t)
}
function interpolate(a: number, b: number, t: number) {
  return a + (b - a) * t
}
function noise(x: number, y: number, z: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  const u = smooth(x - ix),
    v = smooth(y - iy),
    w = smooth(z - iz)
  const j = ix + iy * 73 + iz * 2971
  const row = (k: number) => interpolate(lattice[k & 65535], lattice[(k + 1) & 65535], u)
  return interpolate(
    interpolate(row(j), row(j + 73), v),
    interpolate(row(j + 2971), row(j + 3044), v),
    w,
  )
}

export function makeCloud() {
  const rand = randomSource(1251)
  const data: number[] = []
  const rows = 246
  for (let j = 0; j < rows; j++) {
    const lat = Math.PI * ((j + 0.5) / rows - 0.5)
    const columns = Math.round(rows * 2 * Math.cos(lat))
    for (let k = 0; k < columns; k++) {
      const lon = (Math.PI * 2 * k) / columns
      const { x, y, z } = sphere(lon, lat)
      let field = 0,
        f = 3.5
      for (let n = 0; n < 6; n++, f *= 2.1) field += noise(x * f + 6, y * f, z * f) * 0.62 ** n
      let dot = -1,
        group = 0
      for (let i = 0; i < centers.length; i++) {
        const p = centers[i],
          score = x * p.x + y * p.y + z * p.z
        if (score > dot) {
          dot = score
          group = i
        }
      }
      const distance = Math.sqrt(2 - 2 * dot)
      const signal = Math.exp(-distance * distance * 11)
      const density = field * 0.73 + signal * 0.93 + rand() * 0.34 - 0.48
      const land = density > 0
      if (!land && rand() < 0.4) continue
      const light = land ? 0.26 + rand() * 0.48 + density * 0.32 : 0.02 + rand() * 0.16
      const size = land ? 0.57 + rand() * 0.37 : 0.24 + rand() * 0.26
      data.push(x, y, z, light, size, distance, group, rand())
    }
  }
  return new Float32Array(data)
}
