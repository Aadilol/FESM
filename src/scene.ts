import { createRenderer } from './cloud.ts'
import { backdrop, connections, leader, stars } from './effects.ts'
import { clamp, matchCards, nearestAngle, project, discoveryPosition, sphere } from './geometry.ts'
import { topics, type Conversation } from './topics.ts'

export interface Options {
  groups: Conversation[]
  conversation?: Conversation
  intensity: number[]
  paused: boolean
  rotate: boolean
  cards: boolean
  paths: boolean
  selected: number
  browsing: boolean
  hold: boolean
  reduced: boolean
}

export function mountScene(
  root: HTMLElement,
  initial: Options,
  onTick: (elapsed: number) => void,
  onCards: (ids: number[]) => void,
  onZoom: (zoom: number) => void,
  onPick: (id: number) => void,
) {
  const [sky, base, globe, overlay] = root.querySelectorAll('canvas')
  const pins = root.querySelectorAll<HTMLElement>('.pin:not(.signal)')
  const signals = root.getElementsByClassName('signal')
  function locations(groups: Conversation[]) {
    return groups.map((g) => {
      const { lon, lat } = discoveryPosition(g)
      return sphere(lon, lat)
    })
  }
  let centers = locations(initial.groups)
  const bg = base.getContext('2d')!
  const lines = overlay.getContext('2d')!
  let renderer = createRenderer(globe)
  let options = initial
  let w = 0,
    h = 0,
    dpr = 1,
    mobile = false,
    radius = 0
  let yaw = 0,
    pitch = 0,
    zoom = 1,
    focus = 0,
    elapsed = 0,
    vy = 0,
    vx = 0
  let targetYaw = 0,
    targetPitch = 0,
    targetZoom = 1
  let saved = { yaw, pitch, zoom }
  let last = 0,
    raf = 0,
    dirty = true,
    wait = 0,
    ids: number[] = []
  let prevSecond = -1
  const touches = new Map<number, { x: number; y: number }>()
  let pinchDistance = 0,
    dragged = false,
    lastMotion = 0,
    dragStartX = 0,
    dragStartY = 0
  const controller = new AbortController()
  const signal = controller.signal

  function resize() {
    w = root.clientWidth
    h = root.clientHeight
    mobile = w < 760
    dpr = Math.min(window.devicePixelRatio, 2)
    radius = mobile ? Math.min(w * 0.45, (h - 230) * 0.46) : Math.min(w * 0.269, h * 0.36)
    radius = Math.max(radius, 85)
    for (const canvas of [sky, base, globe, overlay]) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    stars(sky, w, h, dpr)
    dirty = true
  }

  function setZoom(n: number) {
    targetZoom = clamp(n, 0.65, 2.25)
    onZoom(Math.round(targetZoom * 100))
    dirty = true
  }

  function update(next: Options) {
    if (options.groups !== next.groups) centers = locations(next.groups)
    const id = next.selected
    if (id !== options.selected || next.conversation?.key !== options.conversation?.key) {
      vx = vy = 0
      touches.clear()
      if (id >= 0) {
        if (options.selected < 0) saved = { yaw: targetYaw, pitch: targetPitch, zoom: targetZoom }
        const location = next.conversation ? discoveryPosition(next.conversation) : topics[id]
        targetYaw = nearestAngle(yaw, -location.lon)
        targetPitch = location.lat
        setZoom(mobile ? 1.22 : 1.42)
      } else {
        targetYaw = nearestAngle(yaw, saved.yaw)
        targetPitch = saved.pitch
        setZoom(saved.zoom)
        wait = 1
      }
    }
    options = next
    dirty = true
  }

  function reset() {
    saved = { yaw: 0, pitch: 0, zoom: 1 }
    targetYaw = nearestAngle(yaw, 0)
    targetPitch = 0
    vx = vy = 0
    wait = 1.5
    setZoom(1)
  }

  function rotateBy(x: number, y: number) {
    targetYaw += x
    targetPitch = clamp(targetPitch + y, -1.46, 1.46)
    wait = 2
    dirty = true
  }

  const gap = () => {
    const [a, b] = touches.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  root.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || options.selected >= 0 || options.browsing) return
      if ((e.target as Element).closest('.pin')) return
      root.setPointerCapture(e.pointerId)
      vx = vy = 0
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      lastMotion = e.timeStamp
      dragStartX = e.clientX
      dragStartY = e.clientY
      dragged = touches.size > 1
      if (touches.size === 2) pinchDistance = gap()
    },
    { signal },
  )

  root.addEventListener(
    'pointermove',
    (e) => {
      const prev = touches.get(e.pointerId)
      if (!prev) return
      const dx = e.clientX - prev.x,
        dy = e.clientY - prev.y
      prev.x = e.clientX
      prev.y = e.clientY
      if (touches.size >= 2) {
        const length = gap()
        if (pinchDistance > 0) setZoom((targetZoom * length) / pinchDistance)
        pinchDistance = length
        vx = vy = 0
      } else {
        if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 4) dragged = true
        const scale = 1.15 / (radius * zoom)
        rotateBy(dx * scale, dy * scale)
        const speed = 1000 / Math.max(12, e.timeStamp - lastMotion)
        vx = clamp(dx * scale * speed, -2, 2)
        vy = clamp(dy * scale * speed, -2, 2)
      }
      lastMotion = e.timeStamp
    },
    { signal },
  )

  function release(e: PointerEvent) {
    if (!touches.delete(e.pointerId)) return
    if (options.reduced || e.timeStamp - lastMotion > 65) vx = vy = 0
    if (!dragged && e.type === 'pointerup') {
      const x = (e.clientX - w / 2) / (radius * zoom)
      const y = (e.clientY - (mobile ? (h - 132) / 2 : h * 0.493)) / (radius * zoom)
      let best = 0.29,
        id = -1
      project(yaw, pitch).forEach((p, i) => {
        const dist = Math.hypot(x - p.x, y - p.y)
        if (options.intensity[i] && p.z > 0.1 && dist < best) {
          best = dist
          id = i
        }
      })
      if (id >= 0) onPick(id)
    }
  }
  root.addEventListener('pointerup', release, { signal })
  root.addEventListener('pointercancel', release, { signal })
  root.addEventListener('lostpointercapture', release, { signal })
  root.addEventListener(
    'wheel',
    (e) => {
      if (options.browsing) return
      e.preventDefault()
      setZoom(targetZoom * Math.exp(-clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -200, 200) * 0.0015))
    },
    { passive: false, signal },
  )
  globe.addEventListener('webglcontextlost', (e) => e.preventDefault(), { signal })
  globe.addEventListener(
    'webglcontextrestored',
    () => {
      renderer = createRenderer(globe)
      dirty = true
    },
    { signal },
  )

  function draw(now: number) {
    raf = requestAnimationFrame(draw)
    const dt = Math.min(0.08, (now - last) / 1000)
    if (!dirty && dt < 0.015) return
    last = now
    const { paused, rotate, selected, hold, browsing, reduced } = options
    const running = !paused && !browsing
    if (!dirty && !running) return
    wait -= dt
    if (running) elapsed += dt
    const second = Math.floor(elapsed)
    if (second !== prevSecond) {
      onTick(second)
      prevSecond = second
    }
    if (!touches.size && selected < 0) {
      if (Math.abs(vx) + Math.abs(vy) > 0.01) {
        rotateBy(vx * dt, vy * dt)
        vx *= Math.exp(-6 * dt)
        vy *= Math.exp(-6 * dt)
      }
      if (rotate && running && !hold && wait <= 0) targetYaw += dt * 0.024
    }
    const ease = reduced ? 1 : 1 - Math.exp(-dt * (touches.size ? 30 : 6))
    yaw += (targetYaw - yaw) * ease
    pitch += (targetPitch - pitch) * ease
    zoom += (targetZoom - zoom) * (reduced ? 1 : 1 - Math.exp(-dt * 9))
    const focused = selected >= 0 ? 1 : 0
    focus += (focused - focus) * ease
    dirty =
      Math.abs(targetYaw - yaw) +
        Math.abs(targetPitch - pitch) +
        Math.abs(targetZoom - zoom) +
        Math.abs(focus - focused) >
        0.0001 || Math.abs(vx) + Math.abs(vy) > 0.01
    const cx = w * 0.5 - (mobile ? 0 : Math.min(175, w * 0.19)) * focus
    const cy = mobile ? (h - 132) / 2 - focus * 76 : h * 0.493
    const points = project(yaw, pitch)
    const frame = {
      cx,
      cy,
      radius: radius * zoom,
      yaw,
      pitch,
      time: elapsed,
      selected,
      dpr,
      intensity: options.intensity,
    }
    backdrop(bg, frame, points)
    renderer.draw(frame)
    connections(lines, options.paths ? frame : { ...frame, selected: 0 }, points)
    const show = selected < 0 && !browsing && options.cards
    const matched = matchCards(points, ids, zoom, options.intensity)
    if (mobile && show) {
      const valid = matched.filter((i) => i >= 0)
      const index = Math.floor(second / 9) % valid.length
      const item = hold && ids.length && points[ids[0]]?.z > 0.1 ? ids[0] : (valid[index] ?? -1)
      matched.splice(0, 4, item)
    }
    if (matched.length !== ids.length || matched.some((id, i) => id !== ids[i])) {
      ids = matched
      onCards(ids)
      dirty = true
    }
    const boxes: DOMRect[] = []
    if (show)
      root.parentElement!.querySelectorAll<HTMLElement>('.floating').forEach((el) => {
        boxes[Number(el.dataset.slot)] = el.getBoundingClientRect()
      })
    for (let i = 0; i < points.length; i++) {
      const pin = pins[i],
        p = points[i]
      const x = cx + p.x * frame.radius,
        y = cy + p.y * frame.radius
      const slot = show ? ids.indexOf(i) : -1
      const active = slot >= 0 || i === selected
      const visible =
        !options.conversation &&
        options.intensity[i] > 0 &&
        p.z > 0.07 &&
        (selected === -1 || i === selected) &&
        x >= 0 &&
        x <= w &&
        y > 60 &&
        y < h - 62
      if (pin.hidden === visible) pin.hidden = !visible
      if (!visible) continue
      pin.classList.toggle('active', active)
      pin.style.transform = 'translate3d(' + (x - 20) + 'px,' + (y - 20) + 'px,0)'
      if (slot >= 0 && boxes[slot]?.width) leader(lines, boxes[slot], x, y, mobile, w)
    }
    const placed: { x: number; y: number }[] = []
    const markers = project(yaw, pitch, centers)
    for (let i = 0; i < markers.length; i++) {
      const pin = signals[i] as HTMLElement
      if (!pin) continue
      const p = markers[i],
        x = cx + p.x * frame.radius,
        y = cy + p.y * frame.radius
      const visible =
        selected >= 0
          ? options.conversation?.key === options.groups[i].key && p.z > 0
          : options.groups[i].trend !== 'Active' &&
            placed.length < (mobile ? 2 : 3) &&
            p.z > 0.42 &&
            y > 95 &&
            y < h - 90 &&
            x > 28 &&
            x < w - 28 &&
            placed.every((q) => Math.hypot(x - q.x, y - q.y) > 80) &&
            points.every((q) => q.z < 0 || Math.hypot(p.x - q.x, p.y - q.y) * frame.radius > 36)
      pin.hidden = !visible
      if (!visible) continue
      placed.push({ x, y })
      pin.style.transform = 'translate3d(' + (x - 20) + 'px,' + (y - 20) + 'px,0)'
    }
  }

  const observer = new ResizeObserver(resize)
  observer.observe(root)
  resize()
  raf = requestAnimationFrame(draw)
  return {
    update,
    reset,
    rotateBy,
    zoom: (step: number) => setZoom(Math.round((targetZoom + step) * 100) / 100),
    dispose() {
      cancelAnimationFrame(raf)
      controller.abort()
      renderer.dispose()
      observer.disconnect()
    },
  }
}
