import { useLayoutEffect, useRef, useState } from 'react'
import { flight, type Pose } from './camera.ts'

export function useCamera(reduced: MediaQueryList) {
  const [pose, setPose] = useState<Pose>({yaw:0, pitch:0, zoom:1, projection:0})
  const animation = useRef<{frame:number; to:Pose} | null>(null)
  function cancel() {
    if (animation.current) cancelAnimationFrame(animation.current.frame)
    animation.current = null
  }
  useLayoutEffect(() => {
    function settle() {
      if (animation.current && (reduced.matches || document.hidden)) {
        setPose(animation.current.to)
        cancel()
      }
    }
    reduced.addEventListener('change', settle)
    document.addEventListener('visibilitychange', settle)
    return () => {
      cancel()
      reduced.removeEventListener('change', settle)
      document.removeEventListener('visibilitychange', settle)
    }
  }, [reduced])

  function fly(to: Pose, instant = false, durationLimit = Infinity) {
    cancel()
    const path = flight(pose, to)
    if (instant || reduced.matches || document.hidden || !path.duration) {
      setPose(path.to)
      return
    }
    const start = performance.now()
    const duration = Math.min(path.duration, durationLimit)
    let previous = 0
    function draw(now: number) {
      const elapsed = now - start
      if (elapsed >= duration) {
        setPose(path.to)
        animation.current = null
        return
      }
      // Quantize the camera, not the browser's input handlers.
      if (elapsed - previous >= 1000 / 30) {
        previous = elapsed
        setPose(path.at(elapsed * path.duration / duration))
      }
      animation.current = {frame:requestAnimationFrame(draw), to:path.to}
    }
    animation.current = {frame:requestAnimationFrame(draw), to:path.to}
  }
  function steer(update: (p:Pose) => Pose) {
    const projection = animation.current?.to.projection
    cancel()
    setPose(p => update(projection === undefined ? p : {...p, projection}))
  }
  return { pose, fly, steer, animation, setPose }
}
