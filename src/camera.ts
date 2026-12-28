import { clamp, nearestAngle } from './geometry.ts'

export type Pose = { yaw: number; pitch: number; zoom: number; projection: number }
export const rotationHz = 24
export const rotationSpeed = Math.PI / 75 // One turn in 150 seconds.

// Sample from elapsed time so missed frames never lengthen a flight.
export function flight(from: Pose, destination: Pose) {
  const to = { ...destination, yaw: nearestAngle(from.yaw, destination.yaw) }
  const dx = to.yaw - from.yaw
  const dy = to.pitch - from.pitch
  const angle = Math.hypot(dx, dy)
  const scale = Math.log(to.zoom / from.zoom)
  const morph = Math.abs(to.projection - from.projection)
  const distance = Math.max(angle / Math.PI, Math.abs(scale) / Math.log(16))
  const duration = morph ? 450 * morph : distance < 1e-6 ? 0 : 350 + 250 * Math.min(1, distance)
  // Pull back when moving between distant close-ups to keep the route legible.
  const pullback = morph ? 0 : Math.log(Math.max(1, Math.min(from.zoom, to.zoom))) * Math.min(1, angle / 1.5)
  function at(elapsed: number): Pose {
    if (elapsed >= duration) return to
    const t = clamp(elapsed / duration, 0, 1)
    const f = t*t*(3 - 2*t)
    return {
      yaw: from.yaw + dx*f,
      pitch: from.pitch + dy*f,
      zoom: from.zoom * Math.exp(scale*f - pullback*4*f*(1-f)),
      projection: from.projection + (to.projection - from.projection)*f,
    }
  }
  return { duration, at, to }
}
