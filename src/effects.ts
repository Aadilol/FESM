import { randomSource, type Positions } from './geometry.ts'
import type { Frame } from './cloud.ts'

const rand = randomSource(9876)
const dust = Array.from({ length: 2600 }, (_, i) => {
  const angle = rand() * Math.PI * 2
  const r = 1 + rand() ** 3 * 0.6
  return {
    x: Math.cos(angle) * r,
    y: Math.sin(angle) * r,
    size: rand() ** 3 * 2.6 + 0.5,
    phase: i * 4.7,
  }
})

export function stars(canvas: HTMLCanvasElement, width: number, height: number, dpr: number) {
  const random = randomSource(813)
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  for (let i = 0; i < (width * height) / 800; i++) {
    const x = random() * width,
      y = random() * height,
      size = 0.45 + random() ** 5 * 1.8
    ctx.fillStyle = i % 7 === 0 ? '#afddff' : '#4192ff'
    ctx.globalAlpha = 0.15 + random() ** 3 * 0.81
    ctx.fillRect(x, y, size, size)
  }
  ctx.fillStyle = '#638bca'
  ctx.globalAlpha = 0.48
  for (let x = (width / 2) % 144; x < width; x += 144) {
    for (let y = (height / 2) % 144; y < height; y += 144) {
      ctx.fillRect(x - 3, y, 7, 1)
      ctx.fillRect(x, y - 3, 1, 7)
    }
  }
  ctx.globalAlpha = 1
}

export function backdrop(ctx: CanvasRenderingContext2D, f: Frame, points: Positions) {
  const { cx, cy, radius: r, dpr, time } = f
  ctx.setTransform(dpr, 0, 0, dpr, cx * dpr, cy * dpr)
  ctx.clearRect(-cx, -cy, ctx.canvas.width / dpr, ctx.canvas.height / dpr)
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.48)
  for (const [p, c] of [
    [0, '#03112a'],
    [0.46, '#020d20'],
    [0.59, '#001745'],
    [0.65, '#02256e'],
    [0.673, '#1969df'],
    [0.682, '#1056db88'],
    [0.72, '#063eab47'],
    [0.83, '#06276c1c'],
    [1, '#04144700'],
  ] as const)
    halo.addColorStop(p, c)
  ctx.fillStyle = halo
  ctx.fillRect(-r * 1.5, -r * 1.5, 3 * r, 3 * r)
  for (const [i, p] of points.entries()) {
    if (!f.intensity[i] || p.z < 0.1) continue
    const x = p.x * r,
      y = p.y * r
    const light = ctx.createRadialGradient(x, y, 0, x, y, r * 0.42)
    light.addColorStop(0, '#0055eb9c')
    light.addColorStop(1, '#0038ad00')
    ctx.fillStyle = light
    ctx.fillRect(x - r * 0.43, y - r * 0.43, 0.86 * r, 0.86 * r)
  }
  ctx.fillStyle = '#388bff'
  for (const p of dust) {
    const drift = 1 + 0.012 * Math.sin(p.phase + time * 0.6)
    ctx.globalAlpha = 0.38 + 0.32 * Math.sin(p.phase + time * 0.88)
    ctx.fillRect(p.x * r * drift, p.y * r * drift, p.size, p.size)
  }
  ctx.globalAlpha = 1
}

export function connections(ctx: CanvasRenderingContext2D, f: Frame, points: Positions) {
  const { cx, cy, radius: r, dpr, time } = f
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, ctx.canvas.width / dpr, ctx.canvas.height / dpr)
  if (f.selected !== -1) return
  ctx.lineWidth = 0.8
  for (let i = 0; i < points.length; i++) {
    const j = (i * 7 + 3) % points.length
    if (!f.intensity[i] || !f.intensity[j]) continue
    const a = points[i],
      b = points[j]
    const dot = a.x * b.x + a.y * b.y + a.z * b.z
    if (dot < -0.45 || dot > 0.87 || (a.z < 0 && b.z < 0)) continue
    const progress = (time * 0.12 + i * 0.38) % 1
    let prev = false
    ctx.beginPath()
    for (let k = 0; k <= 80; k++) {
      const t = k / 80
      const x = a.x + (b.x - a.x) * t,
        y = a.y + (b.y - a.y) * t,
        z = a.z + (b.z - a.z) * t
      const h = (1 + Math.sin(t * Math.PI) * (0.1 + (i % 4) * 0.055)) / Math.hypot(x, y, z)
      if (z < 0 && Math.hypot(x, y) * h < 1.007) {
        prev = false
        continue
      }
      const X = cx + r * x * h,
        Y = cy + r * y * h
      if (!prev) ctx.moveTo(X, Y)
      else ctx.lineTo(X, Y)
      prev = true
      if (Math.abs(progress - t) < 0.007) {
        ctx.fillStyle = '#b7e9ff'
        ctx.fillRect(X - 1.2, Y - 1.2, 2.4, 2.4)
      }
    }
    ctx.strokeStyle = 'rgba(102,181,255,.41)'
    ctx.stroke()
  }
}

export function leader(
  ctx: CanvasRenderingContext2D,
  rect: DOMRect,
  x: number,
  y: number,
  mobile: boolean,
  width: number,
) {
  const sign = rect.left < width * 0.5 ? 1 : -1
  const sx = sign > 0 ? rect.right : rect.left
  const sy = rect.top + rect.height * 0.5
  ctx.beginPath()
  if (mobile) {
    ctx.moveTo(rect.left + rect.width * 0.5, rect.top)
    ctx.lineTo(x, y)
  } else {
    const dx = Math.max(15, Math.min(Math.abs(y - sy), Math.abs(x - sx) * 0.6))
    ctx.moveTo(sx, sy)
    ctx.lineTo(x - sign * dx, sy)
    ctx.lineTo(x, y)
    ctx.fillStyle = '#a6d4ff'
    ctx.fillRect(sx - 2, sy - 2, 4, 4)
  }
  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(157,201,255,.66)'
  ctx.stroke()
}
