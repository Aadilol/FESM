import { shareId, sharedView } from './share.ts'
import { ShareContext } from './Share.tsx'
import { analyze } from './brief.ts'
import { useFeedback } from './feedback.ts'
import { SourceHealth } from './SourceHealth.tsx'
import { summarizeHealth } from './health.ts'
import { newsByCountry, reportKey, type NewsReport } from './news.ts'
import { EvolutionContext, EvolutionPanel } from './EvolutionPanel.tsx'
import { Geographic } from './Geographic.tsx'
import { type Origin, origins, profileOrigins, countries, rad, earthCenter } from './geography.ts'
import { regional, localPublishers, type Area } from './regions.ts'
import { tree } from './treemap.ts'
import { views, Help, Tab, Button, Disclosure, Tooltip } from './UI.tsx'
const steps = ['Globe', 'Topics', 'Discover', 'Briefing']
const ranges = [1, 6, 24, 168] as const
import { Briefing } from './Briefing.tsx'
import { Emerging } from './Emerging.tsx'
import { emerging } from './emerging.ts'
import { TraceOrigin, type Session } from './TraceOrigin.tsx'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { frameAt, trackConversation, hour } from './history.ts'
import { topics, type Cluster, type Conversation } from './topics.ts'
import { usePulse, offline } from './pulse.ts'
import { VisitPanel, useVisit } from './Visit.tsx'
import { useTimeMachine } from './TimeMachine.tsx'
import { Timeline } from './Timeline.tsx'
import { Card, candidates, choose, type Entry } from './Card.tsx'
import { project, clamp, nearestAngle } from './geometry.ts'
import { layout, locations, paint } from './raster.ts'
import { squares } from './squares.ts'
import map from './map.json'

function Wordmark() {
  const glyphs = [
    '11111/10000/10000/11110/10000/10000/10000',
    '11111/10000/10000/11110/10000/10000/11111',
    '01111/10000/10000/01110/00001/00001/11110',
    '10001/11011/10101/10001/10001/10001/10001',
  ]
  return (
    <svg className="word" viewBox="0 0 23 7" aria-label="FESM" role="img">
      {glyphs.map((glyph, i) =>
        glyph
          .split('/')
          .map((row, y) =>
            row
              .split('')
              .map(
                (v, x) =>
                  v === '1' && (
                    <rect key={i + '-' + x + '-' + y} x={6 * i + x} y={y} width="1" height="1" />
                  ),
              ),
          ),
      )}
    </svg>
  )
}
const incoming = sharedView(new URLSearchParams(location.search))
const editionLink = !incoming && new URLSearchParams(location.search).has('edition')
const viewSize = () => [innerWidth, innerHeight]
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
export default function Atlas() {
  const [size, resize] = useState(viewSize),
    [w, h] = size
  const [dark, setDark] = useState(false),
    [settings, setSettings] = useState(false),
    [healthOpen, showHealth] = useState(false),
    [search, setSearch] = useState(false),
    [query, filter] = useState('')
  const [profilesOnly, setProfilesOnly] = useState(false)
  const [crossOnly, setCrossOnly] = useState(false)
  const [highOnly, setHighOnly] = useState(false)
  const [localOnly, setLocalOnly] = useState(false)
  const [showNews, setNews] = useState(true)
  const [section, setSection] = useState('All news')
  const [earthMode, setEarth] = useState(false)
  const [area,setArea] = useState<Area>()
  const [flat,setFlat] = useState(false)
  const areaZoom = area ? Math.min(16,area.zoom*(flat?1.8:1)) : 1
  const keepView = useRef(false)
  const [viewHidden,hideView]=useState(false)
  const [folded, fold] = useState(false)
  const [headline, setHeadline] = useState('')
  const [evolution, showEvolution] = useState<{report:NewsReport; at:number}>()
  const [country, updateCountry] = useState(-1)
  const [city, setCity] = useState<{ name: string; point: [number, number] }>()
  function setCountry(id: number, target?: typeof city) {
    setHeadline('')
    updateCountry(id)
    setCity(target)
    if (id < 1 && geographic) setZoom(areaZoom)
    if (id === country && !target && !city && id > 0) setZoom((z) => Math.max(z, 5))
  }
  const [tab, setTab] = useState(editionLink ? 'Briefing' : views[0]),
    [selected, select] = useState(-1),
    [target, setTarget] = useState<Conversation>(),
    [hover, preview] = useState(-1)
  const overlay = useRef<HTMLCanvasElement>(null),
    regions = useRef(new Map<number, number[][]>())
  const [collapsed, collapse] = useState(false)
  const [expanded, expand] = useState(false),
    [live, setLive] = useState(true),
    [tick, step] = useState(0),
    [paused, pause] = useState(reduced.matches),
    [paths, showPaths] = useState(true)
  const [zoom, setZoom] = useState(1),
    [[yaw, pitch], camera] = useState([0, 0]),
    [bad, block] = useState<string[]>([]),
    [held, hold] = useState(false)
  const driftStart = useRef(0)
  const [wipe, sweep] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null),
    batch = useRef<ReturnType<typeof squares> | null>(null)
  const hit = useRef<(x: number, y: number) => number | undefined>(() => undefined)
  const touch = useRef(new Map<number, number[]>()),
    moved = useRef(false)
  const [briefKey, setBriefKey] = useState<string>()
  function readBrief(g?: Conversation) {
    m.pause()
    setBriefKey(g?.key)
    changeTab('Briefing')
  }
  const [guide, setGuide] = useState(() =>
    incoming || editionLink || location.hash || localStorage.getItem('murmur-tour') ? -1 : 0,
  )
  const [hint, setHint] = useState(() => !localStorage.getItem('murmur-hint'))
  const { feedback, toggleFeedback, snapSound } = useFeedback()
  useLayoutEffect(() => {
    if (!settings && !search) return
    const panel = document.querySelector<HTMLElement>(search ? 'main > .search' : 'main > .sheet')
    if (!panel) return
    const previous = document.activeElement
    const cycle = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || panel.querySelector(':popover-open')) return
      const items = [...panel.querySelectorAll<HTMLElement>('button, input, a[href], select, summary')]
        .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length)
      if (document.activeElement === items[event.shiftKey ? 0 : items.length - 1]) {
        event.preventDefault()
        items[event.shiftKey ? items.length - 1 : 0]?.focus()
      }
    }
    panel.addEventListener('keydown', cycle)
    const siblings = [...panel.parentElement!.children].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== panel && !el.inert,
    )
    siblings.forEach(el => { el.inert = true })
    panel.querySelector<HTMLElement>(search ? 'input' : 'button')?.focus()
    return () => {
      panel.removeEventListener('keydown', cycle)
      siblings.forEach(el => { el.inert = false })
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }, [settings, search, healthOpen])
  function finish() {
    setGuide(-1)
    localStorage.setItem('murmur-tour', '1')
  }
  const [picker, setPicker] = useState(false)
  const [trace, setTrace] = useState<Session>()
  const pulse = usePulse(!!trace),
    m = useTimeMachine(live && !trace, incoming?.hours),
    data = live ? pulse.data : (m.moment ?? pulse.data)
  const sourceLabel = useMemo(() => summarizeHealth(pulse.data).label, [pulse.data])
  const { clusters, discovery, asOf } = data
  const geographic = earthMode && tab === 'Globe'
  const eventReports = useMemo(() => new Map(evolution
    ? pulse.data.news?.map(r => [reportKey(r.url),r] as const) : []),[evolution,pulse.data.news])
  const allNews = useMemo(
    () =>
      geographic && showNews
        ? newsByCountry(pulse.data.news ?? [], asOf, m.hours, section, localOnly, highOnly, crossOnly)
        : undefined,
    [geographic, showNews, pulse.data.news, asOf, m.hours, section, localOnly, highOnly, crossOnly],
  )
  const allOrigins = useMemo(
    () => (geographic && !showNews ? origins(data, m.frames, m.start) : new Map<number, Origin[]>()),
    [geographic, showNews, data, m.frames, m.start],
  )
  const unscopedOrigins = useMemo(
    () => (profilesOnly ? profileOrigins(allOrigins) : allOrigins),
    [profilesOnly, allOrigins],
  )
  const news = useMemo(()=>allNews && regional(allNews,area),[allNews,area])
  const originMap = useMemo(()=>regional(unscopedOrigins,area),[unscopedOrigins,area])
  const publishers = useMemo(()=>pulse.data.health?.regional && localPublishers(pulse.data.health.regional),[pulse.data.health])
  const earth = geographic ? (news ?? originMap) : undefined
  const activeCountry = earth?.has(country) ? country : -1
  const [homeLon, homeLat] = useMemo(() => earthCenter(earth), [earth])
  const tracking = useMemo(() => trackConversation(m.frames, target), [m.frames, target])
  const group = live ? discovery.groups.find((g) => g.key === target?.key) : tracking[m.index]
  const first = tracking.findIndex(Boolean)
  const signals = useMemo(() => emerging(data), [data])
  const [sharedHistory, setSharedHistory] = useState(!!incoming?.at)
  const visit = useVisit(data, signals, live && !trace && !offline && !pulse.error && !sharedHistory)
  const alerts = signals.filter((s) => s.strong)
  function openTrace(initial = group) {
    m.pause()
    setSettings(false)
    setSearch(false)
    setPicker(false)
    setTrace({
      snapshot: data,
      frames: m.frames.filter((f) => f.asOf <= asOf),
      initial,
      topic: selected,
      replay: !live,
    })
  }
  const handled = useRef(false)
  const [notice, notify] = useState('')
  useEffect(() => {
    if (!incoming || handled.current || !pulse.data.asOf || m.loading) return
    const { at, hours, country, story, brief, trace, section, local, high, cross } = incoming
    if ((at || trace) && !m.first && !m.error) return
    handled.current = true
    setSharedHistory(false)
    const snapshot = at ? m.frames[frameAt(m.frames, at)] : pulse.data
    if (!snapshot || (at && (snapshot.asOf > at || at - snapshot.asOf > 30 * 60000))) {
      notify('This moment is no longer available. Showing the live globe.')
      return
    }
    if (country) {
      const id = countries.findIndex(c => c.code === country)
      const available = newsByCountry(pulse.data.news ?? [], snapshot.asOf, hours, section, local, high, cross).get(id)
      const report = story && available?.flatMap(s => s.reports).find(r => shareId(r.url) === story)
      if (!available?.length || (story && !report)) {
        notify('This coverage is outside the available window. Showing global headlines.')
        setEarth(true)
        return
      }
      setEarth(true)
      setSection(section)
      setLocalOnly(local)
      setHighOnly(high)
      setCrossOnly(cross)
      setCountry(id)
      if (report) setHeadline(report.url)
    } else {
      const group = snapshot.discovery.groups.find(g => shareId(g.key) === (brief || trace))
      if (!group || (brief && !analyze(group, snapshot.asOf))) {
        notify('This conversation is no longer available. Showing the live globe.')
        return
      }
      if (brief) readBrief(group)
      else setTrace({ snapshot, frames: m.frames.filter(f => f.asOf <= snapshot.asOf),
        initial: group, topic: -1, replay: !!at })
    }
    if (at) { setLive(false); m.jump(snapshot.asOf) }
  }, [pulse.data, m.first, m.frames, m.loading, m.error])
  function closeTrace() {
    history.replaceState(null, '', location.pathname + location.search)
    setTrace(undefined)
  }
  useEffect(() => {
    function route() {
      if (location.hash.startsWith('#trace=') && pulse.ready) {
        const key = new URLSearchParams(location.hash.slice(1)).get('trace')
        const at = Number(new URLSearchParams(location.hash.slice(1)).get('at'))
        if (at && m.start && at < m.start && m.hours !== 168) {
          m.changeRange(168)
          return
        }
        const archived = at && m.frames[frameAt(m.frames, at)]
        const past =
          archived && archived.asOf <= at && archived.discovery.groups.find((g) => g.key === key)
        const g = discovery.groups.find((g) => g.key === key)
        if (archived && past) {
          setPicker(false)
          setSearch(false)
          setTrace({
            snapshot: archived,
            frames: m.frames.filter((f) => f.asOf <= at),
            initial: past,
            topic: -1,
            replay: true,
          })
        } else if (g) openTrace(g)
        else {
          history.replaceState(null, '', location.pathname + location.search)
          setPicker(true)
          setSearch(true)
        }
      } else if (!location.hash) setTrace(undefined)
    }
    if (!trace && location.hash.startsWith('#trace=') && !m.loading && (m.frames.length || m.error)) route()
    window.addEventListener('hashchange', route)
    return () => window.removeEventListener('hashchange', route)
  }, [discovery.groups, m.frames, m.loading])
  const drift = tab === 'Discover',
    directory = !drift && tab !== 'Globe',
    focus = selected >= 0
  const l = layout(w, h, zoom, focus),
    { c, snap, mobile } = l
  if (tab === 'Globe' && !mobile) {
    l.cy = snap((h + 16) / 2)
    l.radius = Math.max(
      8,
      snap(Math.min(352, w * 0.239, (h - (geographic ? 304 : 224)) / 2) * zoom * (focus ? 1.12 : 1)),
    )
  }
  if (tab === 'Globe' && mobile && !focus) {
    const bottom = geographic ? h * 0.61 - 48 : h * 0.59
    l.cy = snap((132 + bottom) / 2)
    l.radius = Math.max(c * 6, snap(Math.min(w * 0.47, (bottom - 144) / 2) * zoom))
  }
  if (mobile && w >= 560 && h <= 500 && !directory) {
    const bottom = h - (geographic ? 72 : 32)
    l.cx = snap(w * 0.25)
    l.cy = snap((132 + bottom) / 2)
    l.radius = snap(Math.min(w * 0.22, Math.max(36, (bottom - 138) / 2)) * zoom)
  } else if (mobile && drift) {
    const bottom = Math.max(210, h * 0.38, h - 396)
    l.cy = snap((132 + bottom) / 2)
    l.radius = snap(Math.min(w * 0.45, (bottom - 138) / 2) * zoom)
  }
  const cx = l.cx
  const full = expanded || (!collapsed && !mobile && !directory)
  const canFold=!!news && activeCountry<0 && !mobile
  const leftClosed=canFold && folded
  const rightClosed=canFold && viewHidden
  const wideMap=leftClosed||rightClosed
  const mapOnly=leftClosed&&rightClosed
  if(wideMap){
    const left=leftClosed?64:Math.min(288,w*.25-24)+24
    const right=rightClosed?64:Math.min(304,w*.25-24)+24
    const bottom=h-(full?88:32)-(mapOnly?8:56)
    l.cx=snap((w+left-right)/2)
    l.cy=snap((112+bottom)/2)
    l.radius=Math.max(c,snap(Math.min((w-left-right)/2,(bottom-112)/2)*zoom))
  }
  l.flat = geographic && flat
  if (l.flat) {
    const width = mobile ? (w>=560 && h<=500 ? w/2 : w) :
      w-(leftClosed?64:Math.min(312,w*.25))-(rightClosed?64:Math.min(328,w*.25))
    const height = mobile ? (w>=560 && h<=500 ? h-210 : h*.61-186) : h-290
    l.radius = snap(Math.max(60,Math.min(width/2-c,height))*zoom)
  }
  const { cy, radius: r } = l
  const points = project(yaw, pitch, locations)
  const active = clusters.filter((t) => t.count).sort((a, b) => b.count - a.count)
  const related = (i: number) =>
    active.filter((a) => a.id !== i).sort((a, b) => map.affinity[i][b.id] - map.affinity[i][a.id])
  const growth = (t: Cluster) => t.history[23] - t.history[22]
  const covered = active.filter((t) => discovery.groups.some((g) => g.anchor === t.id))
  const tour = (covered.length > 1 ? covered : active).slice().sort((a, b) => surprise(b) - surprise(a))
  function surprise(t: Cluster) {
    return (
      growth(t) +
      Math.log1p(t.score) * (1 - (related(t.id)[0] ? map.affinity[t.id][related(t.id)[0].id] : 0))
    )
  }
  useEffect(() => {
    if (drift && !focus && tour[0]) pick(tour[0].id, undefined, 'Discover')
  }, [drift, focus, clusters])
  const current = clusters[selected]
  const neighbors = focus
    ? related(selected)
        .filter(
          (t) =>
            points[t.id].z > 0.15 && cy + r * points[t.id].y > 96 && cy + r * points[t.id].y < h - 112,
        )
        .slice(0, 3)
    : []
  const pool = useMemo(
    () =>
      candidates(clusters, pulse.data.media ?? {}).map((e) =>
        bad.includes(e.image) ? { ...e, image: '' } : e,
      ),
    [clusters, pulse.data.media, bad],
  )
  const deck = useRef<HTMLElement>(null)
  const [page, setPage] = useState(0)
  const cardRows = !mobile && !focus && h >= 680 ? 3 : 2
  const cardBand = h - (full ? 88 : 32) - 112
  const visibleIds = points
    .map((p, i) =>
      p.z > 0.16 && Math.abs(p.x * r) < cx && cy + p.y * r >= 104 && cy + p.y * r < h - (full ? 88 : 32)
        ? i
        : -1,
    )
    .join(',')
  const stopGroup = drift ? discovery.groups.find((g) => g.anchor === selected) : undefined
  const cards = useMemo(() => {
    if (stopGroup && current)
      return choose(
        stopGroup.stories.map((post) => ({
          post,
          item: current,
          image: bad.includes(pulse.data.media?.[post.url] ?? '')
            ? undefined
            : pulse.data.media?.[post.url],
        })),
        0,
        1,
      )
    const visible = new Set(visibleIds.split(',').map(Number))
    const choices = target
      ? (group?.stories ?? []).map(
          (post) => pool.find((e) => e.post.url === post.url) ?? { item: current, post },
        )
      : focus
        ? pool.filter((e) => e.item === current)
        : mobile
          ? pool
          : pool.filter((e) => visible.has(e.item.id))
    const entries = choose(choices, page, drift ? 1 : mobile || focus ? 3 : cardRows * 2)
    if (focus || mobile) return entries
    // Assign the leftmost topics to the left rail and keep each rail in latitude order.
    entries.sort((a, b) => points[a.item.id].x - points[b.item.id].x)
    const byY = (a: Entry, b: Entry) => points[a.item.id].y - points[b.item.id].y
    const left = entries.splice(0, Math.ceil(entries.length / 2)).sort(byY)
    entries.sort(byY)
    return left.flatMap((entry, i) => (entries[i] ? [entry, entries[i]] : [entry]))
  }, [pool, page, current, group, target, mobile, drift, focus, cardRows, visibleIds, stopGroup])
  const bars = useMemo(
    () =>
      Array.from({ length: 240 }, (_, i) => {
        const time = m.start + ((m.end - m.start) * i) / 239,
          idx = frameAt(m.frames, time),
          f = m.frames[idx]
        if (!f || time - f.asOf > hour / 2) return -1
        if (target) return tracking[idx]?.stories.filter((s) => time - s.published < hour).length ?? 0
        return focus
          ? f.clusters[selected].history[23]
          : f.clusters.reduce((a, t) => a + t.history[23], 0)
      }),
    [m.frames, selected, target, tracking],
  )
  const progress = live ? 1 : (m.at - m.start) / (m.end - m.start || 1)
  function pick(i: number, g?: Conversation, mode = 'Globe') {
    driftStart.current = tick
    if (i >= 0 && mode === 'Globe') setEarth(false)
    setCountry(-1)
    select(i)
    setTarget(g)
    if (mode !== tab) {
      expand(false)
      collapse(false)
      if (mode !== 'Briefing') setBriefKey(undefined)
    }
    setTab(mode)
    setPicker(false)
    setSearch(false)
    setSettings(false)
    preview(-1)
    hold(false)
    setPage(0)
    setZoom(1)
  }
  function changeTab(mode: string) {
    pick(mode === 'Discover' ? (tour[0]?.id ?? -1) : -1, undefined, mode)
  }
  function focusReport(code:string,url:string,time?:number) {
    setArea(undefined)
    changeTab('Globe')
    setEarth(true)
    setNews(true)
    setSection('All news')
    setHighOnly(false)
    setLocalOnly(false)
    setCrossOnly(false)
    fold(false)
    setCountry(countries.findIndex(c => c.code === code))
    setHeadline(url)
    if (time) {
      setLive(false)
      m.jump(time)
    } else m.changeRange(168)
  }
  function next(random: boolean, dir = 1) {
    const choices = tour.filter((t) => t.id !== selected)
    const next = random
      ? choices[Math.floor(Math.random() * choices.length)]
      : tour[(tour.findIndex((t) => t.id === selected) + dir + tour.length) % tour.length]
    if (next) pick(next.id, undefined, 'Discover')
  }
  function scale(f: number) {
    setZoom((z) => clamp(z * f, geographic ? 1 : 0.65, geographic ? 16 : 2.5))
  }
  useEffect(() => {
    const sync = () => resize(viewSize())
    const reduce = () => pause(reduced.matches)
    window.addEventListener('resize', sync)
    reduced.addEventListener('change', reduce)
    return () => {
      window.removeEventListener('resize', sync)
      reduced.removeEventListener('change', reduce)
    }
  }, [])
  useEffect(() => {
    if (
      (geographic && (flat || area || activeCountry >= 0 || zoom > 1)) ||
      hover >= 0 ||
      trace ||
      paused ||
      directory ||
      !live ||
      held ||
      settings ||
      search
    )
      return
    const id = setInterval(() => step((t) => t + 1), 1000 / 12)
    return () => clearInterval(id)
  }, [geographic, flat, area, zoom, activeCountry, hover, trace, paused, directory, live, held, settings, search])
  useEffect(() => {
    if (!tick) return
    if (drift && tick - driftStart.current >= 240) {
      driftStart.current = tick
      next(false)
    }
    if (activeCountry < 0 && !focus && !touch.current.size && tick % 4 === 0)
      camera(([y, p]) => [y + 0.006, p])
  }, [tick])
  useEffect(() => {
    if (drift || trace || hover >= 0 || !live || held || paused || settings || search || directory)
      return
    const timer = setInterval(() => {
      setPage((p) => p + 1)
    }, 10000)
    return () => clearInterval(timer)
  }, [hover, trace, live, held, paused, settings, search, tab, selected])
  useEffect(() => {
    if (keepView.current) {
      keepView.current = false
      return
    }
    const place = countries[Math.max(0, activeCountry)]
    const [lon, lat] = geographic
      ? city && activeCountry > 0
        ? [city.point[0] * rad, city.point[1] * rad]
        : place.code
          ? [place.lon * rad, place.lat * rad]
          : area ? [area.lon*rad,area.lat*rad] : flat ? [0,0] : [homeLon, homeLat]
      : focus
        ? map.coords[selected]
        : [0, 0]
    const targetScale = geographic && activeCountry > 0 ? (city ? (flat?16:10) : (flat?9:5))
      : geographic && area ? areaZoom : zoom
    const to = nearestAngle(yaw, -lon)
    let n = reduced.matches ? 6 : 0
    function fly() {
      const f = n / 6
      if (targetScale !== zoom) setZoom(zoom + (targetScale - zoom) * f)
      camera([yaw + (to - yaw) * f, pitch + (lat - pitch) * f])
      sweep(n === 6 ? 0 : f)
    }
    fly()
    if (n === 6) return
    const timer = setInterval(() => {
      n++
      fly()
      if (n === 6) clearInterval(timer)
    }, 30)
    return () => clearInterval(timer)
  }, [selected, tab, geographic, activeCountry, city, flat, area])
  useLayoutEffect(() => {
    const nav = document.getElementById('main-views')
    const active = nav?.querySelector<HTMLElement>('[aria-current]')
    if (nav && active && nav.scrollWidth > nav.clientWidth)
      nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2
  }, [tab, w])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return
      if (trace) return
      if (e.key === 'Escape' && document.querySelector(':popover-open')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPicker(false)
        setSettings(false)
        setSearch((v) => !v)
        filter('')
        return
      }
      if (e.key === 'Escape') {
        if (guide >= 0 && !settings && !search) {
          finish()
          return
        }
        if (settings || search) {
          setSettings(false)
          setSearch(false)
        } else if (document.querySelector('details[open]'))
          document.querySelectorAll('details[open]').forEach((el) => el.removeAttribute('open'))
        else if (expanded) expand(false)
        else if (activeCountry >= 0) setCountry(-1)
        else if (focus) pick(-1)
        return
      }
      if (settings || search || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (/^[1-6]$/.test(e.key)) {
        finish()
        setBriefKey(undefined)
        changeTab(views[+e.key - 1])
        return
      }
      if (e.key === '[' || e.key === ']') {
        m.pause()
        m.jump(m.end)
        m.changeRange(
          ranges[clamp(ranges.findIndex((v) => v === m.hours) + (e.key === '[' ? -1 : 1), 0, 3)],
        )
        setLive(true)
        return
      }
      if (!e.repeat && e.key.toLowerCase() === 't') {
        setSettings(false)
        setSearch(true)
        setPicker(true)
        filter('')
        return
      }
      if (!directory && (e.key === '+' || e.key === '=')) scale(1.1)
      if (!directory && e.key === '-') scale(1 / 1.1)
      if (tab === 'Globe' && (e.target === canvas.current || e.target === document.body) && e.key.startsWith('Arrow')) {
        e.preventDefault()
        pause(true)
        const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
        const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
        camera([yaw + dx * 0.1, clamp(pitch + dy * 0.1, -1.5, 1.5)])
        snapSound()
      }
      if (
        e.key === ' ' &&
        !(e.target instanceof HTMLButtonElement) &&
        !(e.target instanceof HTMLElement && e.target.closest('summary'))
      ) {
        e.preventDefault()
        if (live && !directory) pause(!paused)
        else if (live) {
          setLive(false)
          expand(true)
          m.toggle()
        } else m.toggle()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useLayoutEffect(() => {
    const el = canvas.current!
    batch.current ??= squares(el)
    hit.current = paint(
      batch.current,
      el.parentElement!,
      l,
      clusters,
      yaw,
      pitch,
      selected,
      tick,
      bars,
      progress,
      directory,
      full,
      paths,
      wipe,
      regions.current,
      earth,
    )
  }, [
    earth,
    flat,
    leftClosed,rightClosed,
    w,
    h,
    zoom,
    selected,
    tick,
    clusters,
    bars,
    progress,
    tab,
    full,
    paths,
    wipe,
    yaw,
    pitch,
    dark,
    live,
  ])
  useLayoutEffect(() => {
    const ctx = overlay.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    if (hover < 0 || directory) return
    const style = getComputedStyle(canvas.current!.parentElement!)
    for (const [x, y, level] of regions.current.get(hover) ?? []) {
      ctx.fillStyle = style.getPropertyValue('--blue-' + (4 - level))
      ctx.fillRect(x + 1, y + 1, c - 1, c - 1)
      ctx.fillStyle = style.getPropertyValue('--ink')
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ])
        if (hit.current(x + dx * c, y + dy * c) !== hover)
          ctx.fillRect(x + (dx === 1 ? c - 1 : 0), y + (dy === 1 ? c - 1 : 0), dx ? 1 : c, dy ? 1 : c)
    }
  }, [hover, directory, w, h, tick, yaw, pitch, zoom, dark, clusters, flat, earth])
  function fail(url: string) {
    block((b) => (b.includes(url) ? b : [...b, url]))
  }
  const placed: number[][] = []
  const pins = [...active]
    .sort(
      (a, b) =>
        Number(cards.some((e) => e.item.id === b.id)) - Number(cards.some((e) => e.item.id === a.id)),
    )
    .filter((t) => {
      const p = points[t.id],
        x = snap(cx + p.x * r),
        y = snap(cy + p.y * r)
      if (
        p.z < 0.35 ||
        y < 96 ||
        y > h - 136 ||
        x < 70 ||
        x > w - 70 ||
        zoom < 0.8 ||
        placed.some(([a, b]) => Math.abs(a - x) < 144 && Math.abs(b - y) < 48)
      )
        return false
      placed.push([x, y])
      return true
    })
    .slice(0, mobile ? 3 : 6)
  const cw = snap(drift ? clamp(w * 0.29, 272, 376) : clamp(w * 0.218, 168, 272))
  const ranged = active
    .map((t) => ({
      ...t,
      count: m.hours >= 168 ? t.count : t.history.slice(-m.hours).reduce((a, b) => a + b, 0),
    }))
    .filter((t) => t.count)
    .sort((a, b) => b.count - a.count)
  const day = (t: Cluster) => t.history.reduce((a, v) => a + v, 0)
  const delta = (t: Cluster) => day(t) - (t.previousDay ?? day(t))
  const tone = (t: Cluster) =>
    delta(t) > 0 ? (t.previousDay && day(t) > 1.5 * t.previousDay ? 1 : 2) : delta(t) === 0 ? 3 : 4
  const stops = cards.map((entry, i) => {
    const id = focus ? selected : entry.item.id,
      p = points[id],
      right = focus ? i !== 1 : i % 2 === 1,
      upper = focus ? i === 0 : i < 2
    const count = Math.ceil((cards.length - Number(right)) / 2)
    const y = drift
      ? cy
      : focus
        ? snap(cy + (upper ? -1 : 1) * Math.min(184, (h - 176) * 0.245))
        : snap(104 + (cardBand * (Math.floor(i / 2) + 0.5)) / count)
    const x = right ? snap(w - cw - w * 0.035) : snap(w * 0.035)
    const px = snap(cx + p.x * r),
      py = snap(cy + p.y * r)
    return {
      id,
      x,
      y,
      px,
      py,
      start: right ? x : x + cw,
      mid: snap((px + (right ? x : x + cw)) / 2),
      visible: p.z > 0,
    }
  })

  const matches = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase())
  function previewCard(e?: Entry) {
    return e && <Card key={e.post.url} entry={e} now={asOf} fail={fail} pick={() => pick(e.item.id)} />
  }
  const minTile = Math.ceil(40 / c) + 1
  const top = snap(mobile ? 222 : 176),
    gap = 4 * c
  const columns = Math.max(minTile, Math.floor((w - gap * 2) / c))
  const available = Math.max(48, h - top - (full ? (mobile ? 126 : 96) : mobile ? 36 : 48))
  const rows = Math.max(
    Math.floor(available / c),
    minTile * Math.ceil(active.length / Math.floor(columns / minTile)),
  )
  return (
    <ShareContext.Provider value={{ hours: m.hours, at: live ? 0 : asOf, section, local: localOnly, high: highOnly, cross: crossOnly }}>
    <EvolutionContext.Provider value={(report, cutoff) => {m.pause(); showEvolution({report,at:cutoff ?? asOf})}}>
    <main
      data-dark={dark}
      data-paused={paused || !live}
      className={
        (tab === 'Globe' ? 'globe-screen ' : '') +
        (focus ? 'focus ' : '') +
        (cardRows === 3 ? 'six-up ' : '') +
        (geographic ? 'earth-view ' : '') +
        (drift ? 'drift ' : '') +
        (expanded ? 'wide' : '') +
        (!full ? ' compact' : '')
      }
      style={
        {
          '--cw': cw + 'px',
          '--story-height': Math.floor(cardBand / cardRows / c) * c - 16 + 'px',
        } as React.CSSProperties
      }
    >
      <span role="status" className="sr-only">{tab === 'Globe' ? (geographic ? flat ? 'World map' : 'Geographic globe' : 'Semantic globe') : tab} · {live ? 'Live view' : 'Historical view'}</span>
      <a className="skip-control" href="#main-views">Skip to navigation</a>
      {tab === 'Globe' && (
        <select className="skip-control" aria-label={earth ? 'Explore a country' : 'Explore a topic'}
          value={earth ? activeCountry : selected}
          onChange={e => {
            const id = Number(e.target.value)
            if (earth) setCountry(id)
            else pick(id)
          }}>
          <option value={-1}>{earth ? 'All countries' : 'All topics'}</option>
          {earth ? [...earth.keys()].filter(id => id > 0)
            .sort((a,b) => countries[a].name.localeCompare(countries[b].name))
            .map(id => <option key={id} value={id}>{countries[id].name}</option>)
            : active.map(item => <option key={item.id} value={item.id}>{topics[item.id].name}</option>)}
        </select>
      )}
      <canvas
        ref={canvas}
        className="world"
        tabIndex={tab === 'Globe' ? 0 : undefined}
        aria-hidden={tab !== 'Globe'}
        role="group"
        aria-description={l.flat ? 'Arrow keys pan. Plus and minus zoom. Choose Regions to explore countries.' : 'Arrow keys rotate. Plus and minus zoom. Use Topics or the geographic list to select a region.'}
        aria-label={geographic ? flat ? 'Interactive world map' : 'Interactive Earth globe' : 'Interactive topic globe'}
        onWheel={(e) => { if (!e.ctrlKey && !e.metaKey) scale(Math.exp(-e.deltaY * 0.001)) }}
        onPointerLeave={() => preview(-1)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          touch.current.set(e.pointerId, [e.clientX, e.clientY])
          moved.current = touch.current.size > 1
        }}
        onPointerMove={(e) => {
          const prev = touch.current.get(e.pointerId)
          if (!prev) {
            const idx = hit.current(e.clientX, e.clientY) ?? -1
            e.currentTarget.style.cursor = idx >= 0 ? 'pointer' : 'grab'
            if (hover !== idx) {
              preview(idx)
              if (idx >= 0) snapSound()
            }
            return
          }
          preview(-1)
          e.currentTarget.style.cursor = 'grabbing'
          const dx = e.clientX - prev[0],
            dy = e.clientY - prev[1]
          if (!moved.current && Math.abs(dx) + Math.abs(dy) < 4) return
          moved.current = true
          const other = [...touch.current.values()].find((a) => a !== prev)
          if (other)
            scale(
              Math.hypot(e.clientX - other[0], e.clientY - other[1]) /
                Math.max(1, Math.hypot(prev[0] - other[0], prev[1] - other[1])),
            )
          else {
            const rate = (l.flat ? Math.PI : 1) / r
            camera([yaw + dx * rate, clamp(pitch + dy * rate, -1.5, 1.5)])
          }
          touch.current.set(e.pointerId, [e.clientX, e.clientY])
        }}
        onPointerCancel={(e) => touch.current.delete(e.pointerId)}
        onPointerUp={(e) => {
          touch.current.delete(e.pointerId)
          if (!moved.current) {
            snapSound(e.pointerType === 'touch')
            const id = hit.current(e.clientX, e.clientY) ?? -1
            if (geographic) {
              if (id > 0) setCountry(id)
            } else pick(id)
          }
        }}
      />
      <canvas aria-hidden="true" ref={overlay} width={w} height={h} className="route" />
      {!geographic && hover >= 0 && clusters[hover] && (
        <Tooltip>
          {topics[hover].name} · {day(clusters[hover])} posts in 24h ·{' '}
          {clusters[hover].previousDay === undefined
            ? 'No comparison'
            : (delta(clusters[hover]) >= 0 ? '+' : '') + delta(clusters[hover]) + ' vs previous day'}
        </Tooltip>
      )}
      <header>
        <div className="mast">
          <button
            title="FESM — Four Eyes See More (Than Two)"
            aria-label="FESM home"
            onClick={() => {
              finish()
              changeTab('Globe')
            }}
          >
            <Wordmark />
          </button>
        </div>
        <nav id="main-views" tabIndex={-1} aria-label="Main views">
          {views.map((name) => (
            <Tab
              key={name}
              aria-current={tab === name ? "page" : undefined}
              aria-pressed={tab === name}
              onClick={(e) => {
                finish()
                setBriefKey(undefined)
                changeTab(name)
                e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' })
              }}
            >
              {name}
            </Tab>
          ))}
        </nav>
        <div className="tools">
          <button
            className="state"
            title="Source health"
            aria-expanded={settings && healthOpen}
            data-current={live && !offline && !pulse.error && sourceLabel.startsWith('Live')}
            onClick={() => {
              setSearch(false)
              showHealth(true)
              setSettings(!settings || !healthOpen)
            }}
          >
            {!live
              ? 'History'
              : offline
                ? 'Snapshot'
                : pulse.error ? 'Cached' : sourceLabel}
          </button>
          {!live && (
            <Button
              level="primary"
              onClick={() => {
                m.pause()
                m.jump(m.end)
                setLive(true)
              }}
            >
              Back to live
            </Button>
          )}
          <button
            className="find"
            aria-label="Search ⌘K" aria-keyshortcuts="Control+k Meta+k"
            onClick={() => {
              setSettings(false)
              setPicker(false)
              filter('')
              setSearch(true)
            }}
          >
            <svg width="18" height="18" viewBox="0 0 18 18">
              <path d="M2 2H12V12H2ZM12 12L17 17" stroke="currentColor" strokeWidth="2" fill="none" />
            </svg>
            <span>Search ⌘K</span>
          </button>
          <button
            aria-label="Settings"
            onClick={() => {
              showHealth(false)
              setSearch(false)
              setSettings(!settings || healthOpen)
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24">
              <path stroke="currentColor" strokeWidth="2" d="M2 5H22M2 12H22M2 19H22" />
              <path fill="currentColor" d="M6 2h5v6H6zM14 9h5v6h-5zM5 16h5v6H5z" />
            </svg>
          </button>
        </div>
      </header>
      <div className="bar-title">
        {live && !trace && !offline && !pulse.error && (tab === 'Globe' || tab === 'Briefing') &&
          <VisitPanel visit={visit} explore={g => pick(g.anchor,g)} openStory={focusReport}/>}
        <span className="prose">Timeline · Showing: past {m.hours === 168 ? '7d' : m.hours + 'h'}</span>
        <Help view={news ? 'News' : geographic ? 'Geographic' : tab} />
      </div>
      {!pulse.ready && !pulse.error && !offline && (
        <div className="tip" role="status">
          <span className="loading">
            Loading posts <b />
            <b />
            <b />
          </span>
        </div>
      )}
      {pulse.error && !active.length && (
        <div className="tourbox">
          Couldn’t load posts. <Button onClick={pulse.refresh}>Retry</Button>
        </div>
      )}
      {guide >= 0 && !trace && !settings && !search && (
        <section className="tourbox">
          <strong>{steps[guide] + ' · ' + (guide + 1) + ' / 4'}</strong>
          <p>
            {
              [
                'Drag to rotate. Pick a blue region to read its posts.',
                'Compare topic size and growth, then open a region.',
                'Drift visits active regions. Pause or skip a stop.',
                  'Read the latest edition or open Conversations to trace a story.',
              ][guide]
            }
          </p>
          <Button
            onClick={() => {
              if (guide === 3) {
                finish()
                return
              }
              setGuide(guide + 1)
              changeTab(steps[guide + 1])
            }}
          >
            {guide === 3 ? 'Finish' : 'Next'}
          </Button>
          <Button level="tertiary" onClick={finish}>
            Dismiss
          </Button>
        </section>
      )}
      {!geographic && hint && guide < 0 && tab === 'Globe' && !focus && (
        <div className="hint">
          Drag to rotate · Click a region · Scroll to zoom
          <button
            aria-label="Dismiss hint"
            onClick={() => {
              localStorage.setItem('murmur-hint', '1')
              setHint(false)
            }}
          >
            ×
          </button>
        </div>
      )}
      {tab === 'Globe' && (
        <div className="map-mode" role="group" aria-label="Globe model">
          {['Semantic', 'Geographic'].map((label, i) => (
            <Tab
              key={label}
              aria-pressed={geographic === !!i}
              onClick={() => {
                if (geographic !== !!i) {
                  snapSound(mobile)
                  pick(-1)
                  setEarth(!!i)
                }
              }}
            >
              {label}
            </Tab>
          ))}
        </div>
      )}
      {earth && (
        <>
          <Geographic
            tools={{area, publishers, counts:allNews ?? unscopedOrigins,
              projectFlat:value=>{preview(-1);setFlat(value)},
              changeArea:(value,id)=>{
                preview(-1)
                setCountry(id ?? -1)
                setArea(value && {...value})
                fold(false)
                if (!value && !id) {
                  setZoom(1)
                  camera(flat?[0,0]:[-homeLon,homeLat])
                }
              }}}
            key={news ? 'news' : activeCountry}
            rightClosed={rightClosed} hideView={hideView}
            folded={leftClosed}
            fold={fold}
            headline={headline}
            openHeadline={(id, url) => {
              preview(-1)
              setCountry(id)
              setHeadline(url)
            }}
            earth={originMap}
            hours={m.hours}
            news={news}
            asOf={asOf}
            hold={hold}
            crossOnly={crossOnly}
            toggleCross={() => {
              preview(-1)
              setCountry(-1)
              setCrossOnly(!crossOnly)
            }}
            highOnly={highOnly}
            toggleHigh={() => {
              preview(-1)
              setCountry(-1)
              setHighOnly(!highOnly)
            }}
            localOnly={localOnly}
            toggleLocal={() => {
              preview(-1)
              setCountry(-1)
              setLocalOnly(!localOnly)
            }}
            section={section}
            filter={(s) => {
              setSection(s)
              preview(-1)
              if (city) setCountry(country)
            }}
            changeLayer={(value) => {
              if (value !== showNews) {
                setCountry(-1)
                preview(-1)
                setNews(value)
              }
            }}
            all={regional(allOrigins,area)}
            profilesOnly={profilesOnly}
            toggle={() => {
              setCountry(-1)
              preview(-1)
              setProfilesOnly(!profilesOnly)
            }}
            l={l}
            yaw={yaw}
            pitch={pitch}
            zoom={zoom}
            city={city?.name}
            country={activeCountry}
            choose={(id, target) => {
              if (id > 0) snapSound(mobile)
              preview(-1)
              setCountry(id, target)
            }}
            hover={hover}
            preview={preview}
            brief={({ group, snapshot }) => {
              if (snapshot !== data) {
                setLive(false)
                m.jump(snapshot.asOf)
              }
              readBrief(group)
            }}
            trace={({ group, snapshot }) => {
              m.pause()
              setTrace({
                snapshot,
                frames: m.frames.filter((f) => f.asOf <= snapshot.asOf),
                initial: group,
                topic: -1,
                replay: snapshot !== data || !live,
              })
            }}
          />
          <div className={'earth-scale'+(mapOnly?' dock-scale':'')} style={wideMap&&!mapOnly?{left:l.cx}:undefined} role="group" aria-label="Map scale">
            <button aria-label="Zoom out" onClick={() => scale(1 / 1.5)}>
              −
            </button>
            {['World', 'Region', 'Country'].map((name, i) => (
              <button
                key={name}
                aria-pressed={i === (area && activeCountry < 0 && Math.abs(zoom-areaZoom)<0.01 ? 1 : zoom < 1.6 ? 0 : zoom < 4 ? 1 : 2)}
                onClick={() => {
                  preview(-1)
                  if (i === 0) {
                    setArea(undefined)
                    setCountry(-1)
                    setZoom(1)
                    camera(flat?[0,0]:[-homeLon,homeLat])
                  } else {
                    if (i === 1 && activeCountry > 0) {
                      updateCountry(-1)
                      setCity(undefined)
                      keepView.current = true
                    }
                    setZoom(i === 1 ? 2.5 : 6)
                  }
                }}
              >
                {name}
              </button>
            ))}
            <button aria-label="Zoom in" onClick={() => scale(1.5)}>
              +
            </button>
            <span>{Math.round(zoom * 100)}%</span>
          </div>
        </>
      )}
      {!directory && !geographic && (
        <>
          {!mobile && (
            <svg className="route" width={w} height={h}>
              {stops.map(
                ({ x, y, px, py, start, mid, id, visible }, i) =>
                  visible && (
                    <g key={i}>
                      <path
                        d={'M' + start + ' ' + y + ' H' + mid + ' V' + py + ' H' + px}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={hover === id ? 2 : 1}
                      />
                      <rect
                        x={px}
                        y={py}
                        width={c}
                        height={c}
                        fill={alerts.some((a) => a.group.anchor === id) ? 'var(--signal)' : 'var(--ink)'}
                      />
                    </g>
                  ),
              )}
            </svg>
          )}
          {!focus &&
            pins.map((t) => {
              const p = points[t.id]
              const x = snap(cx + p.x * r),
                y = snap(cy + p.y * r)
              const ty = [y, y - 40, y + 40].find(
                (yy) =>
                  yy > 120 &&
                  yy < h - 120 &&
                  (mobile ||
                    !stops.some(
                      (s) =>
                        s.visible &&
                        ((Math.abs(yy - s.py) < 22 &&
                          x > Math.min(s.px, s.mid) - 96 &&
                          x < Math.max(s.px, s.mid) + 96) ||
                          (Math.abs(yy - s.y) < 22 &&
                            x > Math.min(s.start, s.mid) - 96 &&
                            x < Math.max(s.start, s.mid) + 96) ||
                          (Math.abs(s.mid - x) < 96 &&
                            yy > Math.min(s.y, s.py) - 22 &&
                            yy < Math.max(s.y, s.py) + 22)),
                    )),
              )
              if (
                !ty ||
                (!mobile &&
                  stops.some((s) => Math.abs(s.y - ty) < 164 && x > s.x - 96 && x < s.x + cw + 96))
              )
                return null
              return (
                <button
                  onMouseEnter={() => preview(t.id)}
                  onMouseLeave={() => preview(-1)}
                  className={'place' + (alerts.some((s) => s.group.anchor === t.id) ? ' marked' : '')}
                  key={t.id}
                  style={{ left: x, top: ty }}
                  onClick={() => pick(t.id)}
                >
                  {topics[t.id].name}
                </button>
              )
            })}
          {focus && !drift && (
            <aside className="dossier">
              <button onClick={() => pick(-1)}>Globe →</button>
              <h1>{target ? (group?.name ?? 'No match') : topics[selected].name}</h1>
              {(group || discovery.groups.some((g) => g.anchor === selected)) && (
                <button
                  onClick={() => openTrace(group ?? discovery.groups.find((g) => g.anchor === selected))}
                >
                  Trace origin →
                </button>
              )}
              {group && (
                <Button level={live ? 'primary' : 'secondary'} onClick={() => readBrief(group)}>
                  Read brief →
                </Button>
              )}
              {target ? (
                <>
                  {group && (
                    <p>
                      {group.stories.length} posts ·{' '}
                      {alerts.some((s) => s.group.key === group.key) ? 'Strong signal' : group.trend}
                    </p>
                  )}
                  {first >= 0 && (
                    <button
                      onClick={() => {
                        setLive(false)
                        m.jump(m.frames[first].asOf)
                      }}
                    >
                      First match →
                    </button>
                  )}
                </>
              ) : (
                <>
                  <p>
                    {ranged.find((t) => t.id === current.id)?.count ?? 0} posts ·{' '}
                    {m.hours === 168 ? '7D' : m.hours + 'H'}{' '}
                    {growth(current) > 0 && (
                      <>
                        <i>▲</i> Rising
                      </>
                    )}
                  </p>
                  <div className="spark">
                    {current.history.map((v, i) => (
                      <div key={i}>
                        {Array.from(
                          { length: Math.ceil((6 * v) / Math.max(...current.history, 1)) },
                          (_, n) => (
                            <b key={n} />
                          ),
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
              {mobile && neighbors[0] && (
                <button onClick={() => pick(neighbors[0].id)}>
                  Related · {topics[neighbors[0].id].name}
                </button>
              )}{' '}
              <button
                onClick={() => {
                  filter('')
                  setSearch(true)
                }}
              >
                Search posts
              </button>
            </aside>
          )}
          {focus &&
            !drift &&
            !mobile &&
            neighbors.map((t) => {
              const p = points[t.id],
                x = snap(cx + r * p.x),
                y = snap(cy + r * p.y)
              return (
                <div key={t.id}>
                  <svg className="route" width={w} height={h}>
                    <path
                      d={'M' + cx + ' ' + cy + ' H' + x + ' V' + y}
                      fill="none"
                      stroke="currentColor"
                      strokeDasharray="4 4"
                    />
                  </svg>
                  <button
                    className="place neighbor"
                    style={{ left: x, top: y }}
                    onClick={() => pick(t.id)}
                  >
                    Related · {topics[t.id].name}
                  </button>
                </div>
              )
            })}
          {drift && current && (
            <section className="drift-controls">
              <button aria-label="Previous region" onClick={() => next(false, -1)}>
                ◀
              </button>
              <button onClick={() => pause(!paused)}>{paused ? 'Play' : 'Pause'}</button>
              <button aria-label="Next region" onClick={() => next(false)}>
                ▶
              </button>
              <progress aria-label="Time until next region" max="20" value={Math.floor((tick - driftStart.current) / 12)} />
              <Button level={live ? 'primary' : 'secondary'} onClick={() => next(true)}>
                Something else
              </Button>
            </section>
          )}
          {!cards.length && pulse.ready && (
            <div className="tip">Not enough posts for this view. Try another time or choose Topics.</div>
          )}
          <section
            ref={deck}
            aria-label={drift ? "Featured story" : "Stories on the globe"}
            onScrollEnd={() => {
              if (mobile) snapSound(true)
            }}
            className="deck"
            onMouseEnter={() => hold(true)}
            onFocus={() => hold(true)}
            onBlur={() => hold(false)}
            onMouseLeave={() => hold(false)}
          >
            {cards.map((entry, i) => {
              const { x, y, id } = stops[i]
              const match =
                stopGroup ??
                group ??
                discovery.groups.find((g) => g.stories.some((p) => p.url === entry.post.url))
              return (
                <div
                  className={'slot' + (hover === id ? ' lit' : '')}
                  key={i}
                  style={{ left: x, top: y }}
                  onMouseEnter={() => preview(id)}
                  onMouseLeave={() => preview(-1)}
                >
                  <Card
                    trace={() => {
                      if (match) openTrace(match)
                      else {
                        setPicker(true)
                        filter('')
                        setSearch(true)
                      }
                    }}
                    key={entry.post.url}
                    entry={entry}
                    now={asOf}
                    fail={fail}
                    selected={!!focus && i === 0}
                    pick={() => pick(id)}
                  />
                  {drift && current && (
                    <div className="hero-note">
                      <p className="reason">
                        {topics[id].name} · {current.history[23]} posts this hour, {current.history[22]}{' '}
                        last hour. Nearby: {topics[related(id)[0]?.id ?? id].name}.
                      </p>
                      <Button onClick={() => pick(id)}>Explore →</Button>{' '}
                      <Button level="tertiary" onClick={() => readBrief(match)}>
                        {match ? 'Read brief' : 'Daily briefing'} →
                      </Button>
                    </div>
                  )}
                </div>
              )
            })}
          </section>
          {mobile && !expanded && cards.length > 1 && (
            <div className="thumbs">
              {cards.map((e, i) => (
                <button
                  key={i}
                  aria-label={(e.image ? '' : (i + 1) + ' · ') + 'Show ' + e.post.title}
                  onClick={() => {
                    const d = deck.current!
                    d.scrollLeft = (d.children[i] as HTMLElement).offsetLeft - 18
                  }}
                >
                  {e.image ? <img src={e.image} referrerPolicy="no-referrer" alt="" /> : i + 1}
                </button>
              ))}
            </div>
          )}
          <button className="zoom" onClick={() => setZoom(1)} title="Reset zoom">
            {Math.round(zoom * 100)}%
          </button>
        </>
      )}
      {(tab === 'Briefing' || tab === 'Compare') && (
        <Briefing
          editionProps={{live, news:pulse.data.news, visit, focusReport}}
          key={tab + (briefKey ?? '')}
          community={tab === 'Compare'}
          compare={() => changeTab('Compare')}
          initial={briefKey}
          data={data}
          explore={(g) => pick(g.anchor, g)}
          trace={openTrace}
        />
      )}
      {tab === 'Emerging' && (
        <Emerging
          data={data}
          frames={m.frames}
          signals={signals}
          brief={readBrief}
          live={live && !offline}
          explore={(g) => {
            m.pause()
            pick(g.anchor, g)
          }}
          trace={(g) => openTrace(g)}
          rewind={(t) => {
            setLive(false)
            m.jump(t)
          }}
        />
      )}
      {tab === 'Topics' && (
        <section
          className="tree"
          style={{ left: gap, right: gap, top }}
          onMouseLeave={() => preview(-1)}
        >
          <div className="tree-head">
            <h1>Topics</h1>
            <span className="prose">
              Size = posts ({m.hours === 168 ? '7d' : m.hours + 'h'}) · Colour = last 24h vs prior 24h
            </span>
            <span>
              {[4, 3, 2, 1].map((n) => (
                <b key={n} style={{ background: 'var(--blue-' + n + ')' }} />
              ))}
            </span>
          </div>
          <div
            className="tiles"
            style={{
              position: 'relative',
              height: available,
              overflowY: rows * c > available ? 'auto' : 'visible',
            }}
          >
            {tree(ranged, 0, 0, columns, rows, minTile).map(({ item: t, x, y, w, h }) => (
              <button
                key={t.id}
                style={{
                  left: x * c,
                  top: y * c,
                  width: (w - 1) * c,
                  height: (h - 1) * c,
                  background: 'var(--blue-' + Math.max(1, tone(t) - Number(hover === t.id)) + ')',
                  color: (
                    dark ? tone(t) - Number(hover === t.id) === 4 : tone(t) - Number(hover === t.id) <= 1
                  )
                    ? '#fff'
                    : '#0C1822',
                }}
                onFocus={() => preview(t.id)}
                onBlur={() => preview(-1)}
                onMouseLeave={() => preview(-1)}
                onMouseEnter={() => preview(t.id)}
                onClick={() => pick(t.id)}
              >
                {w * c > 86 && h * c > 60 ? (
                  <strong style={{ fontSize: w * c < 152 ? 14 : 22 }}>{topics[t.id].name}</strong>
                ) : <span className="sr-only">{topics[t.id].name}</span>}{' '}
                <span className={w * c > 44 && h * c > 36 ? undefined : 'sr-only'}>{t.count}</span>
                <span className="sr-only">{t.count === 1 ? ' post' : ' posts'}{delta(t) > 0 ? ', rising' : ''}</span>
                {delta(t) > 0 && <i aria-hidden>▲</i>}
              </button>
            ))}
          </div>
          {!mobile && hover >= 0 && (
            <div className="preview">{previewCard(pool.find((e) => e.item.id === hover))}</div>
          )}
        </section>
      )}
      {trace && (
        <TraceOrigin
          session={trace}
          close={closeTrace}
          locate={(g, t) => {
            closeTrace()
            pick(g.anchor, g)
            if (t !== undefined) {
              setLive(false)
              m.jump(t)
            }
          }}
        />
      )}
      <Timeline
        m={m}
        total={ranged.reduce((a, t) => a + t.count, 0)}
        live={live}
        setLive={setLive}
        expanded={full}
        expand={() => {
          collapse(full)
          expand(!full)
        }}
      />
      {notice && <div role="status" className="tourbox">{notice} <Button onClick={() => notify('')}>Dismiss</Button></div>}
      {settings && (
        <section role="dialog" aria-modal="true" aria-label={healthOpen ? "Source health" : "Settings"} className="sheet" data-health={healthOpen}>
          <button onClick={() => setSettings(false)}>
            Close ×
          </button>
          {healthOpen ? <SourceHealth data={pulse.data} error={pulse.error} refresh={pulse.refresh} /> : <>
          <button onClick={() => setDark(!dark)}>{dark ? 'Light' : 'Dark'} paper</button>
          <button onClick={() => pause(!paused)}>{paused ? 'Resume' : 'Pause'} motion</button>
          <button onClick={() => showPaths(!paths)}>Spread particles {paths ? 'on' : 'off'}</button>
          <button
            onClick={() => {
              setSettings(false)
              filter('')
              setSearch(true)
            }}
          >
            Find · ⌘K / Ctrl K
          </button>
          <label>
            Replay speed{' '}
            <select value={m.speed} onChange={(e) => m.setSpeed(+e.target.value)}>
              {[0.5, 1, 2, 4].map((n) => (
                <option value={n} key={n}>
                  {n}×
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => {
              setGuide(0)
              setEarth(false)
              changeTab('Globe')
            }}
          >
            Replay tour
          </button>
          <Disclosure title="Shortcuts">
            <p>
              1–6 switch views · [ ] change range · Space plays or pauses · T traces a conversation ·
              Ctrl/⌘ K searches · Esc closes panels · + and − zoom
            </p>
          </Disclosure>
          <button
            aria-pressed={feedback}
            onClick={toggleFeedback}
          >
            Tick sound & haptics · {feedback ? 'On' : 'Off'}
          </button>
          {discovery.mix && (
            <Disclosure title="Discovery sample">
              <p>
                {discovery.scanned.toLocaleString()} posts · 24h. Communities take turns, rotating feeds
                until the sample fills. Smaller feeds can run out first. Timeline and Compare counts
                remain unweighted.
              </p>
              {Object.entries(discovery.mix)
                .sort((a, b) => b[1] - a[1])
                .map(([name, n]) => (
                  <p key={name}>
                    {name} · {n.toLocaleString()} posts
                  </p>
                ))}
            </Disclosure>
          )}
          <button onClick={() => showHealth(true)}>Source health</button>
          {!offline && <div className="info-links">
            <a href="/about">About FESM →</a>
            <a href="/methodology">How it works →</a>
            <a href="/sources">Sources &amp; attribution →</a>
            <a href="/privacy">Privacy →</a>
            <a href="/terms">Terms of use →</a>
            <a href="/contact">Contact &amp; corrections →</a>
          </div>}
          <button onClick={pulse.refresh}>Refresh feeds</button>
          </>}
        </section>
      )}
      {search && (
        <section role="dialog" aria-modal="true" aria-label="Search" className="search">
          <button
            onClick={() => {
              setPicker(false)
              setSearch(false)
            }}
          >
            Close ×
          </button>
          <input
            aria-label="Search topics, discoveries and posts"
            placeholder="Search topics, discoveries and posts"
            value={query}
            onChange={(e) => filter(e.target.value)}
          />
          <button
            onClick={() => {
              setPicker(!picker)
              filter('')
            }}
          >
            {picker ? 'Search all' : 'Trace origin →'}
          </button>
          {picker && (
            <p>
              {discovery.groups.length
                ? 'Pick a conversation'
                : 'No matches at this time. Try another point on the timeline.'}
            </p>
          )}
          {discovery.groups
            .filter((g) => matches(g.name))
            .slice(0, picker && !query ? 6 : undefined)
            .map((g) => (
              <button key={g.key} onClick={() => (picker ? openTrace(g) : pick(g.anchor, g))}>
                Discovery / {g.name} · {g.stories.length}
              </button>
            ))}
          {!picker &&
            active
              .filter((t) => matches(topics[t.id].name))
              .map((t) => (
                <button key={t.id} onClick={() => pick(t.id)}>
                  Topic / {topics[t.id].name}
                </button>
              ))}
          {!picker &&
            pool
              .filter((e) => matches(e.post.title))
              .map((e) => (
                <a key={e.post.url} href={e.post.url} target="_blank" rel="noreferrer">
                  {e.post.source} / {e.post.title}
                </a>
              ))}
        </section>
      )}
      {evolution && <EvolutionPanel {...evolution} close={() => showEvolution(undefined)}
        frameFor={point => {
          if (m.loading || m.error) return
          const r = eventReports.get(point.url)
          if (!r) return
          const frame = m.frames.find(f => f.asOf >= point.observed && f.asOf <= evolution.at)
          if (frame && frame.asOf - point.observed <= 30 * 60000 &&
              frame.asOf - r.published <= m.hours * 3600000) return frame.asOf
        }}
        rewind={(point,time) => {
          const r = eventReports.get(point.url)
          if (r) focusReport(r.code,r.url,time)
        }}/>}
    </main>
    </EvolutionContext.Provider>
    </ShareContext.Provider>
  )
}
