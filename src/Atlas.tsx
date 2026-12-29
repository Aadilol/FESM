import { PinnedTray, PinsContext, usePins } from './Pinned.tsx'
import type { PinRow } from './pins.ts'
import { blend, panelSpace } from './choreography.ts'
import { usePanels, useStaggeredCards } from './useChoreography.ts'
import { transitionPage } from './motion.ts'
import { preference, remember } from './preferences.ts'
import { Settings } from './Settings.tsx'
import { isEditing, useModalFocus } from './accessibility.ts'
import { SearchPalette } from './SearchPalette.tsx'
import type { SearchResult } from './search.ts'
import { useNavigation } from './navigation.ts'
import { shareId, sharedView } from './share.ts'
import { analyze } from './brief.ts'
import { useFeedback } from './feedback.ts'
import { SourceHealth } from './SourceHealth.tsx'
import { summarizeHealth } from './health.ts'
import { newsByCountry, reportKey, type NewsReport } from './news.ts'
import { EvolutionContext, EvolutionPanel, type StoryOptions } from './EvolutionPanel.tsx'
import { Narrative } from './Narrative.tsx'
import { Geographic } from './Geographic.tsx'
import { countries, rad, earthCenter } from './geography.ts'
import { regional, localPublishers, type Area } from './regions.ts'
import { TopicExplorer, type Lens } from './TopicExplorer.tsx'
import { views, Help, Tab, Button, Disclosure, Tooltip } from './UI.tsx'
const ranges = [1, 6, 24, 168] as const
import { Briefing } from './Briefing.tsx'
import { Emerging } from './Emerging.tsx'
import { emerging, emergingNews } from './emerging.ts'
import { TraceOrigin, type Session } from './TraceOrigin.tsx'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { frameAt, trackConversation, hour, historyGap } from './history.ts'
import { topics, type Cluster, type Conversation } from './topics.ts'
import { usePulse, useVisible, offline, emptySnapshot, publicSnapshotDate } from './pulse.ts'
import { VisitPanel, useVisit } from './Visit.tsx'
import { useTimeMachine } from './TimeMachine.tsx'
import { newsTiles } from './topicTiles.ts'
import { Timeline, type TimelineCount } from './Timeline.tsx'
import { Card, candidates, choose, type Entry } from './Card.tsx'
import { rotationHz, rotationSpeed } from './camera.ts'
import { useCamera } from './useCamera.ts'
import { project, clamp } from './geometry.ts'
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
export default function Atlas() {
  const [size, resize] = useState(viewSize),
    [w, h] = size
  const [dark, setDark] = useState(() => preference('fesm-paper') === 'dark'),
    [settings, setSettings] = useState(false),
    [healthOpen, showHealth] = useState(false),
    [fromSettings, setFromSettings] = useState(false),
    [search, setSearch] = useState(false),
    [query, filter] = useState('')
  const [crossOnly, setCrossOnly] = useState(false)
  const [highOnly, setHighOnly] = useState(false)
  const [localOnly, setLocalOnly] = useState(false)
  const [section, setSection] = useState('All news')
  const [earthMode, setEarth] = useState(() => {
    const savedMode = preference('fesm-globe-mode')
    return savedMode ? savedMode === 'geographic' : !offline || !!publicSnapshotDate
  })
  const zoomMenu = useRef<HTMLDivElement>(null)
  const zoomTrigger = useRef<HTMLButtonElement>(null)
  const [area,setArea] = useState<Area>()
  const [flat,setFlat] = useState(false)
  const areaZoom = area ? Math.min(16,area.zoom*(flat?1.8:1)) : 1
  const keepView = useRef(false)
  const [viewHidden,hideView]=useState(false)
  const [folded, fold] = useState(false)
  const [headline, setHeadline] = useState('')
  const [evolution, showEvolution] = useState<{report:NewsReport; at:number} & StoryOptions>()
  const [country, updateCountry] = useState(-1)
  const [city, setCity] = useState<{ name: string; point: [number, number] }>()
  function setCountry(id: number, target?: typeof city) {
    if (id >= 0 && intro) finish()
    setHeadline('')
    updateCountry(id)
    setCity(target)
    if (id === country && !target && !city && id > 0) {
      const place = countries[id]
      fly({...pose, yaw:-place.lon*rad, pitch:place.lat*rad, projection:Number(flat), zoom:Math.max(zoom, flat ? 9 : 5)})
    }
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
    [paused, pause] = useState(false),
    [paths, showPaths] = useState(() => preference('fesm-spread-particles') !== 'off')
  const { pose, fly, steer, animation, setPose } = useCamera()
  const { yaw, pitch, zoom, projection } = pose
  const [bad, block] = useState<string[]>([]),
    [held, hold] = useState(false)
  const [sharedFeature, setSharedFeature] = useState(() => editionLink ? new URLSearchParams(location.search).get('feature') : null)
  const [editionCount, setEditionCount] = useState<number>()
  const [sampleCount, setSampleCount] = useState<number>()
  const [lens, setLens] = useState<Lens>('Topics')
  const canvas = useRef<HTMLCanvasElement>(null),
    batch = useRef<ReturnType<typeof squares> | null>(null)
  const hit = useRef<(x: number, y: number) => number | undefined>(() => undefined)
  const touch = useRef(new Map<number, number[]>()),
    moved = useRef(false)
  const [briefKey, setBriefKey] = useState<string>()
  function readBrief(g?: Conversation) {
    m.pause()
    setBriefKey(g?.key ?? '')
    changeTab('Briefing')
  }
  const [intro, showIntro] = useState(() =>
    !incoming && !editionLink && !location.hash && !preference('murmur-tour'),
  )
  const introButton = useRef<HTMLButtonElement>(null)
  const { feedback, toggleFeedback, snapSound } = useFeedback()
  const searchPanel = useRef<HTMLElement>(null)
  const settingsPanel = useRef<HTMLElement>(null)
  useModalFocus(searchPanel, search, 'input')
  useModalFocus(settingsPanel, settings, '.settings-close')
  function finish() {
    showIntro(false)
    remember('murmur-tour', '1')
  }
  const [picker, setPicker] = useState(false)
  const [trace, setTrace] = useState<Session>()
  const visiblePage = useVisible()
  const [reportHours, setReportHours] = useState<(typeof ranges)[number]>(incoming?.hours ?? 24)
  const fixedWindow = tab === 'Briefing' ? (briefKey === undefined ? '24h edition' : '24h sample')
    : tab === 'Emerging' ? 'News 3h · Posts 2h'
    : tab === 'Topics' && lens === 'Compare' ? '24h sample' : undefined
  const pulse = usePulse(!!trace),
    m = useTimeMachine(live && !trace, incoming?.depth ?? (incoming?.at ? 168 : 24)),
    data = live ? pulse.data : (m.moment ?? emptySnapshot)
  const bookmarks = usePins(pulse.data)
  const awaitingPulse = live && !pulse.data.asOf && !offline
  const sourceLabel = useMemo(() => summarizeHealth(pulse.data).label, [pulse.data])
  const { clusters, discovery, asOf } = data
  const geographic = earthMode && tab === 'Globe'
  const eventReports = useMemo(() => new Map(evolution
    ? pulse.data.news?.map(r => [reportKey(r.url),r] as const) : []),[evolution,pulse.data.news])
  const allNews = useMemo(
    () =>
      geographic
        ? newsByCountry(pulse.data.news ?? [], asOf, reportHours, section, localOnly, highOnly, crossOnly)
        : undefined,
    [geographic, pulse.data.news, asOf, reportHours, section, localOnly, highOnly, crossOnly],
  )
  const news = useMemo(()=>allNews && regional(allNews,area),[allNews,area])
  const publishers = useMemo(()=>pulse.data.health?.regional && localPublishers(pulse.data.health.regional),[pulse.data.health])
  const earth = news
  const activeCountry = earth?.has(country) ? country : -1
  const [homeLon, homeLat] = useMemo(() => earthCenter(earth), [earth])
  const tracking = useMemo(() => trackConversation(m.frames, target), [m.frames, target])
  const group = live ? discovery.groups.find((g) => g.key === target?.key) : m.moment && tracking[m.index]
  const first = tracking.findIndex(Boolean)
  const signals = useMemo(() => emerging(data), [data])
  const newsSignals = useMemo(() => tab === 'Emerging' ? emergingNews(pulse.data.news ?? [], asOf) : [],
    [tab, pulse.data.news, asOf])
  const [sharedHistory, setSharedHistory] = useState(!!incoming?.at)
  const visit = useVisit(data, signals, live && !trace && !offline && !pulse.error && !sharedHistory)
  const alerts = signals.filter((s) => s.strong)
  function openTrace(initial = group) {
    m.pause()
    setSettings(false)
    setSearch(false)
    setPicker(false)
    setTrace({
      opener: document.activeElement instanceof HTMLElement ? document.activeElement : undefined,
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
    history.replaceState(history.state, '', location.pathname + location.search)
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
  const directory = tab !== 'Globe',
    focus = selected >= 0
  const l = layout(w, h, zoom, focus),
    { c, snap, mobile } = l
  const full = expanded || (!collapsed && !mobile && !directory && h >= 780)
  const footerHeight = full ? 144 : 40
  const pinHeight = bookmarks.rows.length ? 48 : 0
  const timelineHeight = footerHeight + pinHeight
  const landscape = mobile && w >= 560 && h <= 500
  const newsTop = snap(Math.max(210, Math.min(h * .61, h - timelineHeight - 140)))
  const deckTop = snap(Math.max(176, Math.min(h * .60, h - timelineHeight - 154)))
  const Dossier = mobile ? 'details' : 'aside'
  if (tab === 'Globe' && !mobile) {
    l.cy = snap((h + 16) / 2)
    l.radius = Math.max(
      8,
      snap(Math.min(352, w * 0.239, (h - pinHeight - (geographic ? 304 : 224)) / 2) * zoom * (focus ? 1.12 : 1)),
    )
  }
  if (tab === 'Globe' && mobile) {
    const bottom = geographic ? newsTop - 42 : deckTop - (focus ? 42 : 8)
    l.cy = snap((132 + bottom) / 2)
    l.radius = Math.max(c * 6, snap(Math.min(w * 0.47, (bottom - 144) / 2) * zoom))
  }
  if (landscape && !directory) {
    const bottom = h - timelineHeight - (geographic ? 42 : 0)
    l.cx = snap(w * 0.25)
    l.cy = snap((132 + bottom) / 2)
    l.radius = snap(Math.min(w * 0.22, Math.max(36, (bottom - 138) / 2)) * zoom)
  }
  const cx = l.cx
  const canFold=!!news && activeCountry<0 && !mobile
  const leftClosed=canFold && folded
  const rightClosed=canFold && viewHidden
  const panels = usePanels(canFold,leftClosed,rightClosed)
  const space = panelSpace(w,panels.left,panels.right)
  if (space.any) {
    // Compute the globe and the controls from the same interpolated edges.
    const bottom = h - timelineHeight - blend(56,8,space.both)
    l.cx = snap(blend(cx,(w+space.left-space.right)/2,space.any))
    l.cy = snap(blend(l.cy,(112+bottom)/2,space.any))
    const radius = Math.min((w-space.left-space.right)/2,(bottom-112)/2)*zoom
    l.radius = Math.max(c,snap(blend(l.radius,radius,space.any)))
  }
  l.flat = geographic && flat
  if (geographic && projection > 0) {
    const width = mobile ? (w>=560 && h<=500 ? w/2 : w) :
      w-space.left-space.right
    const height = mobile ? (landscape ? h - timelineHeight - 170 : newsTop - 182) : h - pinHeight - 290
    const mapRadius = Math.max(60,Math.min(width/2-c,height))*zoom
    l.radius = snap(l.radius + (mapRadius-l.radius)*projection)
  }
  const { cy, radius: r } = l
  const points = project(yaw, pitch, locations)
  const active = clusters.filter((t) => t.count).sort((a, b) => b.count - a.count)
  const related = (i: number) =>
    active.filter((a) => a.id !== i).sort((a, b) => map.affinity[i][b.id] - map.affinity[i][a.id])
  const growth = (t: Cluster) => t.history[23] - t.history[22]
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
  const searchPosts = useMemo(() => search ? pool.map(entry => entry.post) : [], [search, pool])
  const deck = useRef<HTMLElement>(null)
  const deckPointer = useRef(false)
  const [storyIndex, setStoryIndex] = useState(0)
  const [page, setPage] = useState(0)
  // A deliberate camera change starts a new reading context, even when idle motion is off.
  const [viewpoint, refreshViewpoint] = useState(0)
  const cardRows = !mobile && !focus && h >= 680 ? 3 : 2
  const cardBand = h - timelineHeight - 112
  const visibleIds = points
    .map((p, i) =>
      p.z > 0.16 && Math.abs(p.x * r) < cx && cy + p.y * r >= 104 && cy + p.y * r < h - (full ? 88 : 32)
        ? i
        : -1,
    )
    .join(',')
  const wanted = useMemo(() => {
    if (geographic || directory) return []
    const visible = new Set(visibleIds.split(',').map(Number))
    const choices = target
      ? (group?.stories ?? []).map(
          (post) => pool.find((e) => e.post.url === post.url) ?? { item: current, post },
        )
      : focus
        ? pool.filter((e) => e.item === current)
        : pool.filter((e) => visible.has(e.item.id))
    const entries = choose(choices.filter(({post}) => post.published <= asOf && asOf - post.published < reportHours * hour), page, mobile || focus ? 3 : cardRows * 2, asOf)
    if (focus || mobile) return entries
    // Assign the leftmost topics to the left rail and keep each rail in latitude order.
    entries.sort((a, b) => points[a.item.id].x - points[b.item.id].x)
    const byY = (a: Entry, b: Entry) => points[a.item.id].y - points[b.item.id].y
    const left = entries.splice(0, Math.ceil(entries.length / 2)).sort(byY)
    entries.sort(byY)
    return left.flatMap((entry, i) => (entries[i] ? [entry, entries[i]] : [entry]))
  }, [reportHours, geographic, directory, pool, page, current, group, target, mobile, focus, cardRows, visibleIds, asOf])
  const freezeCards = !visiblePage || !!evolution || !!trace || hover >= 0 || held || paused || settings || search
  const cards = useStaggeredCards(wanted,
    [tab,geographic,selected,target?.key,reportHours,mobile,cardRows,live,viewpoint].join(':'),
    freezeCards, !live || geographic || directory)
  const shownStory = Math.min(storyIndex, Math.max(0, cards.length - 1))
  function moveStory(index: number) {
    const rail = deck.current
    const slide = rail?.children[index] as HTMLElement | undefined
    const first = rail?.firstElementChild as HTMLElement | undefined
    if (!rail || !slide || !first) return
    rail.scrollTo({ left: slide.offsetLeft - first.offsetLeft, behavior: 'smooth' })
    setStoryIndex(index)
  }
  const bars = useMemo(
    () =>
      Array.from({ length: 240 }, (_, i) => {
        const time = m.start + ((m.end - m.start) * i) / 239,
          idx = frameAt(m.frames, time),
          f = m.frames[idx]
        if (!f || time - f.asOf > historyGap) return -1
        if (target) return tracking[idx]?.stories.filter((s) => s.published <= time && time - s.published < hour).length ?? 0
        return focus
          ? f.clusters[selected].history[23]
          : f.clusters.reduce((a, t) => a + t.history[23], 0)
      }),
    [m.frames, m.start, m.end, selected, target, tracking],
  )
  const relatedSnapshot = evolution && evolution.at < data.discovery.asOf
    ? m.frames[frameAt(m.frames,evolution.at)] : data
  const eventMatch = useMemo(() => {
    if (!evolution || !relatedSnapshot || relatedSnapshot.discovery.asOf > evolution.at) return
    const {report, story, at} = evolution
    const reports = story?.shared?.reports ?? story?.reports ?? [report]
    const urls = new Set(reports.filter(r => r.published <= at && r.seen <= at).map(r => reportKey(r.url)))
    const groups = relatedSnapshot.discovery.groups
    const exact = groups.find(g => g.stories.some(p => p.published <= at && urls.has(reportKey(p.url))))
    if (exact) return {group:exact, inferred:false}
    const match = report.eventId && groups.find(g => g.relatedEvents?.includes(report.eventId!))
    if (match) return {group:match, inferred:true}
  },[evolution,relatedSnapshot])
  const relatedConversation = eventMatch?.group
  const progress = live ? 1 : (m.at - m.start) / (m.end - m.start || 1)
  function pick(i: number, g?: Conversation, mode = 'Globe') {
    if (i >= 0 && mode === 'Globe') {
      if (intro) finish()
      setEarth(false)
    }
    setCountry(-1)
    select(i)
    setTarget(g)
    if (mode !== tab) {
      expand(false)
      collapse(false)
      if (mode !== 'Briefing') setBriefKey(undefined)
    }
    if (mode === 'Topics') setLens('Topics')
    setTab(mode)
    setPicker(false)
    setSearch(false)
    setSettings(false)
    preview(-1)
    hold(false)
    setPage(0)
    if (mode === 'Globe' && tab === mode && i < 0 && !focus && activeCountry < 0)
      fly({...pose, zoom:1, projection:Number(geographic && flat)})
  }
  function navigate(mode: string, action?: () => void) {
    transitionPage('page', views.indexOf(mode) - views.indexOf(tab), action ?? (() => {
      finish()
      setBriefKey(undefined)
      changeTab(mode)
    }))
  }
  function changeTab(mode: string) {
    pick(-1, undefined, mode)
  }
  function focusReport(code:string,url:string,time?:number) {
    setArea(undefined)
    changeTab('Globe')
    setEarth(true)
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
    } else setReportHours(168)
  }
  function openSearchResult(target: SearchResult['destination']) {
    if (target.kind === 'topic') return pick(target.id)
    if (target.kind === 'conversation') return pick(target.group.anchor, target.group)
    if (target.kind === 'post') {
      window.open(target.url, '_blank', 'noopener,noreferrer')
      setSearch(false)
      return
    }
    if (target.kind === 'publisher') return
    if (target.kind === 'story') return focusReport(target.report.code, target.report.url, live ? undefined : asOf)
    changeTab('Globe')
    setEarth(true)
    setSection(target.kind === 'category' ? target.category : 'All news')
    setArea(target.kind === 'region' ? target.area : undefined)
    setLocalOnly(false)
    setHighOnly(false)
    setCrossOnly(false)
    fold(false)
    hideView(false)
    if (target.kind === 'country' || target.kind === 'city') {
      const report = target.kind === 'city' ? target.report : undefined
      if (live) setReportHours(168)
      const id = target.kind === 'country' ? target.id : countries.findIndex(c => c.code === target.report.code)
      if (!pulse.data.news?.some(item => item.code === countries[id]?.code && item.seen <= asOf))
        notify('No monitored reports for this place in the available coverage.')
      setCountry(id, report?.cityPoint ? { name: report.place, point: report.cityPoint } : undefined)
    }
  }

  const navigation = { tab, earthMode, selected, target, country, city, area, section, flat,
    highOnly, crossOnly, localOnly, headline, lens, briefKey, live, at: m.at, depth: m.hours, hours: reportHours,
    folded, viewHidden, collapsed, expanded }
  const navigationKey = JSON.stringify([tab, tab === 'Globe' && [earthMode, selected, target?.key, country,
    city?.name, area?.name, section, flat, headline], tab === 'Topics' && lens, tab === 'Briefing' && briefKey])
  useNavigation(navigationKey, navigation, state => {
    setTab(state.tab)
    setEarth(state.earthMode)
    select(state.selected)
    setTarget(state.target)
    updateCountry(state.country)
    setCity(state.city)
    setArea(state.area)
    setSection(state.section)
    setFlat(state.flat)
    setHighOnly(state.highOnly)
    setCrossOnly(state.crossOnly)
    setLocalOnly(state.localOnly)
    setHeadline(state.headline)
    setLens(state.lens)
    setBriefKey(state.briefKey)
    fold(state.folded)
    hideView(state.viewHidden)
    collapse(state.collapsed)
    expand(state.expanded)
    setSettings(false)
    setSearch(false)
    setPicker(false)
    setTrace(undefined)
    showEvolution(undefined)
    preview(-1)
    hold(false)
    m.pause()
    setReportHours(state.hours)
    m.changeRange(state.depth, state.live ? undefined : state.at)
    setLive(state.live)
  })
  function moveWorld(e: React.PointerEvent) {
    const prev = touch.current.get(e.pointerId)
    if (!prev) {
      const idx = hit.current(e.clientX, e.clientY) ?? -1
      canvas.current!.style.cursor = idx >= 0 ? 'pointer' : 'grab'
      if (hover !== idx) {
        preview(idx)
        if (idx >= 0) snapSound()
      }
      return
    }
    preview(-1)
    canvas.current!.style.cursor = 'grabbing'
    const dx = e.clientX - prev[0],
      dy = e.clientY - prev[1]
    if (!moved.current && Math.abs(dx) + Math.abs(dy) < 4) return
    moved.current = true
    resumeRotation.current = performance.now() + 1800
    const other = [...touch.current.values()].find((a) => a !== prev)
    if (other)
      scale(
        Math.hypot(e.clientX - other[0], e.clientY - other[1]) /
          Math.max(1, Math.hypot(prev[0] - other[0], prev[1] - other[1])),
      )
    else {
      const rate = (l.flat ? Math.PI : 1) / r
      steer(p => ({...p, yaw:p.yaw + dx*rate, pitch:clamp(p.pitch + dy*rate, -1.5, 1.5)}))
    }
    touch.current.set(e.pointerId, [e.clientX, e.clientY])
  }

  const resumeRotation = useRef(0)
  function scale(f: number, gradual = false) {
    const scaled = (value:number) => clamp(value*f, geographic ? 1 : 0.65, geographic ? 16 : 2.5)
    if (gradual) {
      // Repeated key presses accumulate against the destination, even between frames.
      const target = animation.current?.to ?? pose
      fly({...target, zoom:scaled(target.zoom)}, false, 200)
    } else {
      steer(p => ({...p, zoom:scaled(p.zoom)}))
    }
  }
  useEffect(() => {
    const sync = () => resize(viewSize())
    window.addEventListener('resize', sync)
    return () => {
      window.removeEventListener('resize', sync)
    }
  }, [])
  useEffect(() => {
    if (
      !visiblePage || evolution ||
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
    // Drive the camera by elapsed time and keep the particle clock at 12 Hz.
    const interval = 1000 / rotationHz
    let last = performance.now(), next = last + interval, particleTime = 0
    let frame = requestAnimationFrame(advance)
    function advance(now: number) {
      frame = requestAnimationFrame(advance)
      if (now < next) return
      const elapsed = Math.min(now - last, 100)
      next = now + interval - (now - next) % interval
      last = now
      particleTime += elapsed
      if (particleTime >= 1000/12) {
        particleTime %= 1000/12
        step(t => t + 1)
      }
      if (!animation.current && activeCountry < 0 && !focus && !touch.current.size && now >= resumeRotation.current)
        setPose(p => ({...p, yaw:p.yaw + rotationSpeed * elapsed/1000}))
    }
    return () => cancelAnimationFrame(frame)
  }, [visiblePage, evolution, geographic, flat, area, zoom, activeCountry, focus, hover, trace, paused, directory, live, held, settings, search])
  useEffect(() => {
    if (!visiblePage || evolution || geographic || trace || hover >= 0 || !live || held || paused || settings || search || directory)
      return
    const timer = setInterval(() => {
      setPage((p) => p + 1)
    }, 10000)
    return () => clearInterval(timer)
  }, [visiblePage, evolution, geographic, hover, trace, live, held, paused, settings, search, tab, selected])
  const previousMode = useRef(geographic)
  useLayoutEffect(() => {
    const changedMode = previousMode.current !== geographic
    previousMode.current = geographic
    if (keepView.current) {
      keepView.current = false
      return
    }
    if (directory) {
      fly({...pose, projection:0, zoom:1}, true)
      return
    }
    const place = countries[Math.max(0, activeCountry)]
    const switching = geographic && !changedMode && projection !== Number(flat)
    const manualZoom = switching && !area && activeCountry < 0 && zoom > 1
    const [lon, lat] = geographic
      ? city && activeCountry > 0
        ? [city.point[0]*rad, city.point[1]*rad]
        : activeCountry > 0 ? [place.lon*rad, place.lat*rad]
          : area ? [area.lon*rad,area.lat*rad] : manualZoom ? [-yaw,pitch]
          : flat ? [0,0] : [homeLon,homeLat]
      : focus ? map.coords[selected] : [0,0]
    const targetZoom = geographic && activeCountry > 0 ? (city ? (flat?16:10) : (flat?9:5))
      : manualZoom ? zoom : geographic ? areaZoom : 1
    fly({yaw:-lon, pitch:lat, zoom:targetZoom, projection:Number(geographic && flat)}, changedMode)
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
        if (intro && !settings && !search) {
          finish()
          return
        }
        if (settings || search) {
          setSettings(false)
          setSearch(false)
        } else if (document.querySelector('details[open]'))
          document.querySelectorAll('details[open]').forEach((el) => el.removeAttribute('open'))
        else if (tab === 'Emerging' && document.querySelector('.emerging-back'))
          document.querySelector<HTMLButtonElement>('.emerging-back')?.click()
        else if (expanded) expand(false)
        else if (activeCountry >= 0) setCountry(-1)
        else if (focus) pick(-1)
        return
      }
      if (settings || search || isEditing(e.target)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (/^[1-4]$/.test(e.key)) {
        if (!e.repeat) navigate(views[+e.key - 1])
        return
      }
      if (e.key === '[' || e.key === ']') {
        const currentRange = fixedWindow ? m.hours : reportHours
        const next = ranges[clamp(ranges.indexOf(currentRange as typeof reportHours) + (e.key === '[' ? -1 : 1), 0, 3)]
        if (fixedWindow) {
          expand(true)
          m.changeRange(next, live ? undefined : m.at)
        } else setReportHours(next)
        return
      }
      if (!e.repeat && e.key.toLowerCase() === 't') {
        setSettings(false)
        setSearch(true)
        setPicker(true)
        filter('')
        return
      }
      if (!directory && (e.key === '+' || e.key === '=')) scale(1.1, true)
      if (!directory && e.key === '-') scale(1 / 1.1, true)
      if (tab === 'Globe' && (e.target === canvas.current || e.target === document.body) && e.key.startsWith('Arrow')) {
        e.preventDefault()
        pause(true)
        if (!geographic && !focus) refreshViewpoint(n => n+1)
        const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
        const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
        steer(p => ({...p, yaw:p.yaw + dx*0.1, pitch:clamp(p.pitch + dy*0.1, -1.5, 1.5)}))
        snapSound()
      }
      if (
        e.key === ' ' &&
        !(e.target instanceof HTMLButtonElement) &&
        !(e.target instanceof HTMLElement && e.target.closest('summary, a[href], [role="button"]'))
      ) {
        e.preventDefault()
        if (live && !directory) pause(!paused)
        else if (live && m.canPlay) {
          setLive(false)
          expand(true)
          m.toggle()
        } else if (!live) m.toggle()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const [rendererVersion, resetRenderer] = useState(0)
  useEffect(() => {
    const el = canvas.current!
    const lost = (event: Event) => event.preventDefault()
    const restored = () => {
      batch.current = null
      resetRenderer(version => version + 1)
    }
    el.addEventListener('webglcontextlost', lost)
    el.addEventListener('webglcontextrestored', restored)
    return () => {
      el.removeEventListener('webglcontextlost', lost)
      el.removeEventListener('webglcontextrestored', restored)
    }
  }, [])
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
      projection,
      regions.current,
      earth,
    )
  }, [
    earth,
    flat,
    rendererVersion,
    l.cx, l.cy, l.radius,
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
    projection,
    yaw,
    pitch,
    dark,
    live,
  ])
  useLayoutEffect(() => {
    const ctx = overlay.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    if (hover < 0 || directory || (projection > 0 && projection < 1)) return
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
  }, [hover, directory, w, h, tick, yaw, pitch, zoom, dark, clusters, flat, projection, earth, l.cx, l.cy, l.radius])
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
  const cw = snap(clamp(w * 0.218, 168, 272))
  const ranged = active
    .map((t) => ({
      ...t,
      count: reportHours >= 168 ? t.count : t.history.slice(-reportHours).reduce((a, b) => a + b, 0),
    }))
    .filter((t) => t.count)
    .sort((a, b) => b.count - a.count)
  const period = reportHours === 168 ? '7d' : reportHours + 'h'
  const mappedTotal = useMemo(() => {
    if (tab !== 'Topics' || (lens !== 'Countries' && lens !== 'Categories')) return undefined
    return newsTiles(pulse.data.news ?? [], asOf, reportHours, lens === 'Countries')
      .reduce((total, tile) => total + tile.count, 0)
  }, [tab, lens, pulse.data.news, asOf, reportHours])
  const geographicTotal = useMemo(() => {
    if (!geographic) return undefined
    const events = activeCountry >= 0 ? news?.get(activeCountry) ?? [] : [...(news?.values() ?? [])].flat()
    const reports = events.flatMap(event => event.reports).filter(report =>
      !city || (report.cityPoint && report.confidence !== 'Limited' && report.place === city.name))
    return new Set(reports.map(report => reportKey(report.url))).size
  }, [geographic, activeCountry, news, city])
  let timelineCount: TimelineCount = { value: ranged.reduce((sum, topic) => sum + topic.count, 0), unit: 'post' }
  if (geographic) {
    timelineCount = { value: asOf ? geographicTotal : undefined, unit: 'report' }
  } else if (tab === 'Topics' && lens === 'Compare') {
    timelineCount = { value: sampleCount, unit: 'compared post', period: '24h' }
  } else if (mappedTotal !== undefined) {
    timelineCount = { value: mappedTotal, unit: 'report' }
  } else if (tab === 'Briefing') {
    timelineCount = briefKey === undefined ? { value: editionCount, unit: 'story', period: 'edition' }
      : { value: discovery.scanned, unit: 'sampled post', period: '24h' }
  } else if (tab === 'Emerging') {
    timelineCount = { value: signals.length + newsSignals.length, unit: 'signal', period: 'scan' }
  } else if (tab === 'Globe' && target) {
    timelineCount = { value: group?.stories.filter(post => post.published <= asOf &&
      asOf - post.published < reportHours * hour).length ?? 0, unit: 'matching post' }
  } else if (tab === 'Globe' && focus) {
    timelineCount = { value: ranged.find(topic => topic.id === selected)?.count ?? 0, unit: 'topic post', period }
  }
  const day = (t: Cluster) => t.history.reduce((a, v) => a + v, 0)
  const delta = (t: Cluster) => day(t) - (t.previousDay ?? day(t))
  const stops = cards.map((entry, i) => {
    const id = focus ? selected : entry.item.id,
      p = points[id],
      right = focus ? i !== 1 : i % 2 === 1,
      upper = focus ? i === 0 : i < 2
    const count = Math.ceil((cards.length - Number(right)) / 2)
    const y = focus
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

  function openStory(report:NewsReport, cutoff?:number, options?:StoryOptions) {
    m.pause()
    const at = cutoff ?? asOf
    const story = options?.story ?? newsByCountry(pulse.data.news ?? [], at, 168, 'All news')
      .get(countries.findIndex(c => c.code === report.code))
      ?.find(item => item.reports.some(candidate => reportKey(candidate.url) === reportKey(report.url)))
    if (live && !offline && !options?.resume && report.eventId) visit.openedEvent(report.eventId, at)
    showEvolution({ ...options, story, report, at })
    bookmarks.openStory(report,at)
  }
  function openPinned(row:PinRow) {
    const latest = pulse.data
    if ('report' in row) {
      openStory(row.report,latest.asOf || row.pin.through,{
        resume:!!row.report.eventId && !offline,
        updateSummary:row.change,
      })
    } else if (row.group) {
      m.pause()
      setTrace({
        snapshot:latest, frames:m.frames.filter(frame => frame.asOf <= latest.asOf),
        initial:row.group, topic:row.group.anchor, replay:false, resume:true, updateSummary:row.change,
      })
    }
  }

  return (
    <PinsContext.Provider value={bookmarks}>
    <EvolutionContext.Provider value={openStory}>
    <main
      onPointerDownCapture={event => {
        if (!(event.target as Element).closest('.geo-pin')) return
        // Stop the target moving under the pointer. A tap still goes to the pin.
        if (animation.current) steer(p => p)
        touch.current.set(event.pointerId, [event.clientX, event.clientY])
        moved.current = touch.current.size > 1
      }}
      onPointerMoveCapture={event => {
        const start = touch.current.get(event.pointerId)
        const world = canvas.current
        if (!start || !world || world.hasPointerCapture(event.pointerId)) return
        if (!event.buttons) {
          touch.current.delete(event.pointerId)
          return
        }
        if (Math.abs(event.clientX-start[0]) + Math.abs(event.clientY-start[1]) < 4) return
        world.setPointerCapture(event.pointerId)
        if (event.target !== world) moveWorld(event)
      }}
      onPointerUpCapture={event => {
        if (event.target !== canvas.current) touch.current.delete(event.pointerId)
      }}
      onPointerCancelCapture={event => touch.current.delete(event.pointerId)}
      data-dark={dark}
      data-unfolding={geographic && projection > 0 && projection < 1}
      data-paused={paused || !live}
      className={
        (tab === 'Globe' ? 'globe-screen ' : '') +
        (focus ? 'focus ' : '') +
        (cardRows === 3 ? 'six-up ' : '') +
        (geographic ? 'earth-view ' : '') +
        (expanded ? 'wide' : '') +
        (landscape ? ' landscape' : '') +
        (!full ? ' compact' : '')
      }
      style={
        {
          '--left-slide': -panels.left*110 + '%',
          '--right-slide': panels.right*110 + '%',
          '--cw': cw + 'px',
          '--mobile-news-top': newsTop + 'px',
          '--mobile-deck-top': deckTop + 'px',
          '--timeline-edge': 'calc(' + footerHeight + 'px + env(safe-area-inset-bottom))',
          '--bar': 'calc(' + timelineHeight + 'px + env(safe-area-inset-bottom))',
          '--story-height': Math.floor(cardBand / cardRows / c) * c - 16 + 'px',
        } as React.CSSProperties
      }
    >
      {tab === 'Globe' && (geographic || !focus || awaitingPulse) &&
        <h1 className="sr-only">{geographic ? flat ? 'World map' : 'Geographic globe' : 'Semantic globe'}</h1>}
      <span role="status" className="sr-only">{tab === 'Globe' ? (geographic ? flat ? 'World map' : 'Geographic globe' : 'Semantic globe') : tab} · {live ? offline ? 'Saved snapshot' : pulse.error ? (pulse.data.asOf ? 'Cached view' : 'Offline') : sourceLabel : 'Historical view'}</span>
      <a className="skip-control" href="#view-content" onClick={event => {
        const view = document.getElementById('view-content')
        if (!view) return
        event.preventDefault()
        view.focus({preventScroll:true})
      }}>Skip to content</a>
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
        id={tab === 'Globe' ? 'view-content' : undefined}
        tabIndex={tab === 'Globe' ? 0 : undefined}
        aria-hidden={tab !== 'Globe'}
        role="group"
        aria-description={l.flat ? 'Arrow keys pan. Plus and minus zoom. Use Filters to explore countries.' : 'Arrow keys rotate. Plus and minus zoom. Use Topics or the geographic list to select a region.'}
        aria-label={geographic ? flat ? 'Interactive world map' : 'Interactive Earth globe' : 'Interactive topic globe'}
        onWheel={(e) => { if (!e.ctrlKey && !e.metaKey) scale(Math.exp(-e.deltaY * 0.001)) }}
        onPointerLeave={() => preview(-1)}
        onPointerDown={(e) => {
          if (animation.current) steer(p => p)
          e.currentTarget.setPointerCapture(e.pointerId)
          touch.current.set(e.pointerId, [e.clientX, e.clientY])
          moved.current = touch.current.size > 1
        }}
        onPointerMove={moveWorld}
        onPointerUp={(e) => {
          if (!touch.current.delete(e.pointerId)) return
          if (moved.current && !geographic && !focus && !touch.current.size) refreshViewpoint(n => n+1)
          if (!moved.current) {
            snapSound(e.pointerType === 'touch')
            const id = hit.current(e.clientX, e.clientY) ?? -1
            if (geographic) {
              if (id > 0) setCountry(id)
              else if (activeCountry > 0) { preview(-1); setCountry(-1) }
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
            onClick={() => navigate('Globe')}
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
                navigate(name)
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
              setFromSettings(false)
              showHealth(true)
              setSettings(!settings || !healthOpen)
            }}
          >
            {publicSnapshotDate ? <span className="snapshot-date">
              {live ? 'Snapshot' : 'History'}
              <time dateTime={publicSnapshotDate} title={publicSnapshotDate}>
                {new Intl.DateTimeFormat('en', { month:'short', day:'numeric', year:'numeric', timeZone:'UTC' }).format(new Date(publicSnapshotDate))}
              </time>
            </span> : !live
              ? 'History'
              : offline
                ? 'Snapshot'
                : pulse.error ? (pulse.data.asOf ? 'Cached' : 'Offline') : sourceLabel}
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
              {offline ? 'Latest' : 'Back to live'}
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
              setFromSettings(false)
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
        {live && !trace && !offline && !pulse.error && tab === 'Globe' &&
          <VisitPanel visit={visit} explore={g => pick(g.anchor,g)} openStory={focusReport}/>}
        <Help view={tab === 'Briefing' && briefKey !== undefined ? 'Conversations' : geographic ? 'News' : tab === 'Topics' && lens === 'Compare' ? 'Compare' : tab} />
      </div>
      {awaitingPulse && !pulse.error && (
        <div className="tip" role="status">
          <span className="loading">
            Loading posts <b />
            <b />
            <b />
          </span>
        </div>
      )}
      {awaitingPulse && pulse.error && (
        <div className="tourbox" role="alert">
          Couldn’t load posts. <Button onClick={() => { pulse.refresh(); if (m.error) m.retry() }}>Retry</Button>
        </div>
      )}
      {!awaitingPulse && <>
      {intro && tab === 'Globe' && live && !trace && !settings && !search && !notice && (
        <aside className="welcome" aria-labelledby="welcome-title">
          <h2 id="welcome-title">Explore FESM</h2>
          <p>{geographic
            ? 'Drag to explore. Pick a country to see its headlines.'
            : 'Drag to explore. Pick a topic to see what people are posting.'} Open Briefing for the day’s top stories.</p>
          <Button ref={introButton} onClick={() => {
            finish()
            canvas.current?.focus({preventScroll:true})
          }}>Got it</Button>
        </aside>
      )}
      {tab === 'Globe' && (
        <div className="map-mode" role="group" aria-label="Globe model">
          {(['Geographic', 'Semantic'] as const).map(label => {
            const earthSelected = label === 'Geographic'
            return (
            <Tab
              key={label}
              aria-pressed={geographic === earthSelected}
              onClick={() => {
                remember('fesm-globe-mode', earthSelected ? 'geographic' : 'semantic')
                if (geographic === earthSelected) return
                snapSound(mobile)
                pick(-1)
                setEarth(earthSelected)
              }}
            >
              {label}
            </Tab>
            )
          })}
          {!geographic && <Button className="explore-conversations" onClick={() => navigate('Briefing', () => readBrief())}>Explore conversations</Button>}
        </div>
      )}
      {earth && (
        <>
          <Geographic
            area={area}
            changeArea={value=>{
              preview(-1)
              setCountry(-1)
              setArea(value)
            }}
            publishers={publishers}
            panelSpace={space}
            rightClosed={panels.right === 1} hideView={hideView}
            folded={panels.left === 1}
            fold={fold}
            headline={headline}
            openHeadline={(id, url) => {
              preview(-1)
              setCountry(id)
              setHeadline(url)
            }}
            hours={reportHours}
            news={news}
            asOf={asOf}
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
          />
          <div className="earth-scale" style={canFold ? {
            left:blend(l.cx,w-2*c,space.both),
            transform:'translateX(' + (-50*(1+space.both)) + '%)',
          } : undefined} role="group" aria-label="Map scale">
            <div role="group" aria-label="Projection" className="projection">
              <Tab aria-pressed={!flat} onClick={()=>{preview(-1);setFlat(false)}}>Globe</Tab>
              <Tab aria-pressed={flat} onClick={()=>{preview(-1);setFlat(true)}}>Map</Tab>
            </div>
            <div className="zoom-controls" role="group" aria-label="Zoom">
            <button aria-label="Zoom out" onClick={() => scale(1 / 1.5, true)}>
              −
            </button>
            <button ref={zoomTrigger} className="zoom-readout" popoverTarget="map-zoom-presets"
              aria-label={Math.round(zoom * 100) + '% zoom. Choose a zoom preset'}
              onClick={event => {
                const rect = event.currentTarget.getBoundingClientRect()
                const menu = zoomMenu.current
                if (!menu) return
                menu.style.left = clamp(rect.left, 8, w - 168) + 'px'
                menu.style.bottom = h - rect.top + c + 'px'
              }}>
              {Math.round(zoom * 100)}%
            </button>
            <button aria-label="Zoom in" onClick={() => scale(1.5, true)}>+</button></div>
            <div id="map-zoom-presets" className="zoom-presets" ref={zoomMenu} popover="auto"
              role="group" aria-label="Zoom presets">
              {(['World', 'Region', 'Country'] as const).map((name, i) => (
                <button
                  key={name}
                  aria-pressed={i === (area && activeCountry < 0 && Math.abs(zoom - areaZoom) < 0.01
                    ? 1 : zoom < 1.6 ? 0 : zoom < 4 ? 1 : 2)}
                  onClick={() => {
                    preview(-1)
                    if (name === 'World') {
                      setArea(undefined)
                      setCountry(-1)
                      fly({zoom:1, yaw:flat ? 0 : -homeLon, pitch:flat ? 0 : homeLat, projection:Number(flat)})
                    } else {
                      if (name === 'Region' && activeCountry > 0) {
                        updateCountry(-1)
                        setCity(undefined)
                        keepView.current = true
                      }
                      fly({...pose, projection:Number(flat), zoom:name === 'Region' ? 2.5 : 6})
                    }
                    zoomMenu.current?.hidePopover()
                    zoomTrigger.current?.focus({ preventScroll: true })
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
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
          {focus && (
            <Dossier className="dossier">
              {mobile && <summary>{target ? (group?.name ?? 'No match') : topics[selected].name}</summary>}
              <button onClick={() => pick(-1)}>Globe →</button>
              <h1 className={mobile ? 'sr-only' : undefined}>{target ? (group?.name ?? 'No match') : topics[selected].name}</h1>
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
                    {reportHours === 168 ? '7D' : reportHours + 'H'}{' '}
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
              )}
            </Dossier>
          )}
          {focus &&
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
          {!cards.length && (pulse.ready || pulse.loaded) && (
            <div className="tip">Not enough posts for this view. Try another time or choose Topics.</div>
          )}
          <section
            ref={deck}
            aria-label="Stories on the globe"
            aria-roledescription={mobile ? 'carousel' : undefined}
            onScroll={event => {
              if (!mobile) return
              const rail = event.currentTarget
              const slides = Array.from(rail.children) as HTMLElement[]
              const left = rail.scrollLeft + (slides[0]?.offsetLeft ?? 0)
              let index = 0
              slides.forEach((slide, candidate) => {
                if (Math.abs(slide.offsetLeft - left) < Math.abs(slides[index].offsetLeft - left)) index = candidate
              })
              setStoryIndex(index)
            }}
            onScrollEnd={() => { if (mobile) snapSound(true) }}
            onKeyDown={event => {
              if (!mobile || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
              event.preventDefault()
              moveStory(clamp(shownStory + (event.key === 'ArrowRight' ? 1 : -1), 0, cards.length - 1))
            }}
            className="deck"
            onMouseEnter={() => { deckPointer.current = true; hold(true) }}
            onMouseLeave={event => {
              deckPointer.current = false
              hold(event.currentTarget.contains(document.activeElement))
            }}
            onFocus={() => hold(true)}
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) hold(deckPointer.current)
            }}
          >
            {cards.map((entry, i) => {
              const { x, y, id } = stops[i]
              const match = discovery.groups.find((g) => g.stories.some((p) => p.url === entry.post.url))
              return (
                <div
                  className={'slot' + (hover === id ? ' lit' : '')}
                  key={i}
                  role={mobile ? 'group' : undefined}
                  aria-label={mobile ? 'Story ' + (i + 1) + ' of ' + cards.length : undefined}
                  style={{ left: x, top: y }}
                  onMouseEnter={() => preview(id)}
                  onMouseLeave={() => preview(-1)}
                >
                  <Card
                    trace={match ? () => openTrace(match) : undefined}
                    key={entry.post.url}
                    entry={entry}
                    now={asOf}
                    fail={fail}
                    selected={!!focus && i === 0}
                    pick={focus ? undefined : () => pick(id)}
                  />
                </div>
              )
            })}
          </section>
          {mobile && cards.length > 1 && (
            <div className="story-navigation" role="group" aria-label="Browse globe stories"
              onFocus={() => hold(true)} onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) hold(deckPointer.current)
              }}>
              <button aria-label="Previous story" aria-disabled={shownStory === 0}
                onClick={() => { if (shownStory > 0) moveStory(shownStory - 1) }}>←</button>
              <span aria-live="polite">{shownStory + 1} of {cards.length}</span>
              <button aria-label="Next story" aria-disabled={shownStory >= cards.length - 1}
                onClick={() => { if (shownStory < cards.length - 1) moveStory(shownStory + 1) }}>→</button>
            </div>
          )}
          <button className="zoom" onClick={() => fly({...pose,zoom:1})} title="Reset zoom">
            {Math.round(zoom * 100)}%
          </button>
        </>
      )}
      {tab === 'Briefing' && (
        <Briefing
          editionProps={{live, sharedFeature, onFeatureHandled: () => setSharedFeature(null), news:pulse.data.news, focusReport, onStoryCount:setEditionCount,
          }}
          onSelect={setBriefKey}
          compare={() => navigate('Topics', () => { changeTab('Topics'); setLens('Compare') })}
          initial={briefKey}
          data={data}
          explore={(g) => navigate('Globe', () => pick(g.anchor, g))}
          trace={openTrace}
        />
      )}
      {tab === 'Emerging' && (
        <Emerging
          data={data}
          frames={m.frames}
          signals={signals}
          news={newsSignals}
          brief={group => navigate('Briefing', () => readBrief(group))}
          live={live && !offline}
          explore={(g) => navigate('Globe', () => {
            m.pause()
            pick(g.anchor, g)
          })}
          trace={(g) => openTrace(g)}
          rewind={(t) => {
            setLive(false)
            m.jump(t)
          }}
        />
      )}
      {tab === 'Topics' && (
        <TopicExplorer
          lens={lens} change={setLens} onSampleCount={setSampleCount} data={data} reports={pulse.data.news}
          hours={reportHours} cell={c} dark={dark} trace={openTrace}
          explore={id => navigate('Globe', () => pick(id))}
          geographic={(countryId, category) => navigate('Globe', () => {
            changeTab('Globe')
            setEarth(true)
            setArea(undefined)
            setSection(category)
            setHighOnly(false)
            setLocalOnly(false)
            setCrossOnly(false)
            fold(false)
            hideView(false)
            setCountry(countryId)
          })}
        />
      )}
      </>}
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
      <PinnedTray rows={bookmarks.rows} compact={mobile} open={openPinned} remove={bookmarks.remove}/>
      <Timeline
        m={m} reportHours={reportHours} setReportHours={setReportHours} fixedWindow={fixedWindow}
        count={awaitingPulse ? {unit: 'post'} : timelineCount}
        chartLabel={tab === 'Globe' && target ? 'Matching posts · per hour' :
          tab === 'Globe' && focus ? 'Topic posts · per hour' : 'Archive activity · posts per hour'}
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
        <section ref={settingsPanel} tabIndex={-1} role="dialog" aria-modal="true"
          aria-label={healthOpen ? 'Source health' : 'Settings'} className="sheet settings-sheet" data-health={healthOpen}>
          <div className="settings-heading">
            {healthOpen ? (fromSettings && <Button level="tertiary" onClick={() => {
              showHealth(false)
              requestAnimationFrame(() => settingsPanel.current?.querySelector<HTMLButtonElement>('.open-source-health')?.focus())
            }}>← Settings</Button>) : <h2>Settings</h2>}
            <Button className="settings-close" level="tertiary" onClick={() => setSettings(false)}>Close</Button>
          </div>
          {healthOpen ? <SourceHealth data={pulse.data} error={pulse.error} refresh={pulse.refresh}/> :
            <Settings dark={dark} setDark={value => {
              setDark(value)
              remember('fesm-paper', value ? 'dark' : 'light')
            }}
              paused={paused} setPaused={pause} particles={paths} setParticles={value => {
                showPaths(value)
                remember('fesm-spread-particles', value ? 'on' : 'off')
              }}
              feedback={feedback} toggleFeedback={toggleFeedback}
              openHealth={() => {
                setFromSettings(true)
                showHealth(true)
                requestAnimationFrame(() => settingsPanel.current?.querySelector<HTMLButtonElement>('.settings-close')?.focus())
              }}
              replayIntro={() => {
                changeTab('Globe')
                setLive(true)
                m.pause()
                m.jump(m.end)
                showIntro(true)
                requestAnimationFrame(() => introButton.current?.focus({preventScroll:true}))
              }}/>}
        </section>
      )}
      {search && <SearchPalette panelRef={searchPanel} data={data} reports={pulse.data.news ?? []}
        posts={searchPosts} picker={picker} query={query} onQuery={filter}
        onToggle={() => { setPicker(!picker); filter('') }}
        onClose={() => { setPicker(false); setSearch(false) }}
        onOpen={openSearchResult} onTrace={openTrace} />}
      {evolution && <EvolutionPanel onResumed={visit.openedEvent} key={evolution.report.url + evolution.at} {...evolution}
        inferred={eventMatch?.inferred}
        narrative={relatedConversation && <Narrative
          posts={relatedConversation.stories.filter(post => post.published <= evolution.at)} asOf={evolution.at}/>}
        close={() => showEvolution(undefined)}
        frameFor={point => {
          if (m.loading || m.error) return
          const r = eventReports.get(point.url)
          if (!r) return
          const frame = m.frames.find(f => f.asOf >= point.observed && f.asOf <= evolution.at)
          if (frame && frame.asOf - point.observed <= 30 * 60000 &&
              frame.asOf - r.published <= reportHours * 3600000) return frame.asOf
        }}
        rewind={(point,time) => {
          const r = eventReports.get(point.url)
          if (r) focusReport(r.code,r.url,time)
        }}/>}
    </main>
    </EvolutionContext.Provider>
    </PinsContext.Provider>
  )
}
