import { CountryNews } from './CountryNews.tsx'
import type { EventStory } from './news.ts'
import { countries, anchors, rad, flatPoint } from './geography.ts'
import type { Area } from './regions.ts'
import './regions.css'
import { project, sphere } from './geometry.ts'
import type { Layout } from './raster.ts'
import { useState } from 'react'
import './geographic.css'

export function Geographic({
  area, changeArea, publishers,
  panelSpace, rightClosed,hideView,
  folded,
  fold,
  headline,
  openHeadline,
  hours,
  asOf,
  news,
  crossOnly,
  toggleCross,
  highOnly,
  toggleHigh,
  localOnly,
  toggleLocal,
  section,
  filter,
  l,
  yaw,
  pitch,
  zoom,
  city,
  country,
  choose,
  hover,
  preview,
}: {
  area?: Area
  changeArea: (value?: Area) => void
  publishers?: Map<string, Set<string>>
  panelSpace: {left:number;right:number}
  rightClosed:boolean
  hideView:(v:boolean)=>void
  folded: boolean
  fold: (v: boolean) => void
  headline: string
  openHeadline: (id: number, url: string) => void
  crossOnly: boolean
  toggleCross: () => void
  highOnly: boolean
  toggleHigh: () => void
  localOnly: boolean
  toggleLocal: () => void
  hours: number
  asOf: number
  news: Map<number, EventStory[]>
  section: string
  filter: (s: string) => void
  l: Layout
  yaw: number
  pitch: number
  zoom: number
  city?: string
  country: number
  choose: (id: number, target?: { name: string; point: [number, number] }) => void
  hover: number
  preview: (id: number) => void
}) {
  const [latest, sort] = useState(false)
  const [inView, switchTab] = useState(false)
  const [pin, save] = useState('')
  const points = l.flat ? countries.map(place=>flatPoint(place.lon,place.lat,yaw,pitch)) : project(yaw, pitch, anchors)
  const { cx, cy, radius, c, snap, w, h, mobile } = l
  const pins = [...news]
    .filter(([id]) => id > 0 && points[id].z > 0)
    .map(([id, list]) => ({
      id,
      list,
      x: snap(cx + points[id].x * radius),
      y: snap(cy + points[id].y * radius),
    }))
  const split = mobile && w >= 560 && h <= 500
  const mapWidth = split ? w / 2 : w
  const inset = mobile ? 4 : Math.min(288, w * 0.25 - 24) + 24
  const leftEdge = mobile || country > 0 ? inset : panelSpace.left
  const rightEdge = mobile || country > 0 ? inset : panelSpace.right
  const inside = (x: number, y: number) =>
    x >= leftEdge &&
    x < mapWidth - (country > 0 && city ? 4 : rightEdge) &&
    y >= (mobile ? 144 : 112) &&
    y < (split ? h - 72 : mobile ? h * 0.61 - 48 : h - 144)
  const visible = new Set(pins.filter((p) => inside(p.x, p.y)).map((p) => p.id))
  const cityPins = new Map<
    string,
    { id: number; name: string; point: [number, number]; x: number; y: number }
  >()
  if (zoom >= 4)
    for (const [id, stories] of news) {
      if (country > 0 && country !== id) continue
      for (const story of stories)
        for (const report of story.reports) {
          const point = report.cityPoint
          if (!point || report.confidence==='Limited') continue
          const p = l.flat ? flatPoint(point[0],point[1],yaw,pitch) :
            project(yaw, pitch, [sphere(point[0] * rad, point[1] * rad)])[0]
          const x = snap(cx + p.x * radius),
            y = snap(cy + p.y * radius)
          if (p.z <= 0 || !inside(x, y)) continue
          visible.add(id)
          cityPins.set(id + report.place, { id, name: report.place, point, x, y })
        }
    }
  const localNews =
    zoom >= 1.6 && country < 0 ? new Map([...news].filter(([id]) => visible.has(id))) : news
  const taken: number[][] = []
  const occupied: [number,number][] = []
  const name = (id: number) => (id ? countries[id].name : 'Unmapped')
  return (
    <>
      {[...cityPins]
        .sort(([, a], [, b]) => Number(b.name === city) - Number(a.name === city))
        .map(([key, p]) => {
          const width = p.name.length * 8 + 48
          const left = p.x + width > mapWidth - rightEdge ? p.x - width : p.x
          if (taken.some(([x, y, d]) => Math.abs(y - p.y) < 40 && x + d > left && left + width > x))
            return null
          taken.push([left, p.y, width])
          occupied.push([p.x,p.y])
          return (
            <button
              key={key}
              aria-label={'Explore '+p.name+', '+name(p.id)}
              className={'geo-pin city' + (left < p.x ? ' reverse' : '')}
              style={{ left: p.x - 20 + c / 2, top: p.y - 20 + c / 2 }}
              onClick={() => choose(p.id, p)}
            >
              <i />
              <span>{p.name}</span>
            </button>
          )
        })}
      {pins
        .sort(
          ({ id: a }, { id: b }) =>
            Number(b === hover || b === country) - Number(a === hover || a === country),
        )
        .map(({ id, list, x, y }) => {
          if (
            zoom >= 1.6 &&
            (!inside(x, y) ||
              taken.some(([a, b, d]) => Math.abs(y - b) < 32 && x >= a - 16 && x < a + d))
          )
            return null
          if (x < 0 || x > mapWidth || y < (mobile ? 132 : 76) || y > (split ? h - 72 : mobile ? h * 0.61 : h - 72)) return null
          // Keep the full 40px button reachable. Suppressed countries remain in the regional list.
          if (occupied.some(([px,py])=>Math.abs(px-x)<40 && Math.abs(py-y)<40)) return null
          occupied.push([x,y])
          const label =
            (mobile || name(id).length > 16 ? countries[id].code : name(id)) + ' · ' + list.length
          const width = label.length * 8 + 32
          const left = [x, x - width].find(
            (start) =>
              start >= leftEdge &&
              start + width < mapWidth - rightEdge &&
              taken.every(([a, b, d]) => Math.abs(b - y) >= 36 || a + d < start || start + width < a) &&
              pins.every(
                (p) =>
                  p.id === id || Math.abs(p.y - y) > 20 || p.x < start - c || p.x > start + width + c,
              ),
          )
          const flip = left !== undefined && left < x
          const show = left !== undefined && taken.length < (zoom >= 1.6 ? 12 : mobile ? 4 : 7)
          if (show) taken.push([left, y, width])
          return (
            <button
              key={id}
              aria-label={
                (show ? label + ' · ' : '') + name(id) +
                ', ' +
                list.length +
                (list.length === 1 ? ' story' : ' stories')
              }
              className={'geo-pin' + (flip ? ' reverse' : '')}
              style={{ left: x - 20 + c / 2, top: y - 20 + c / 2 }}
              onFocus={() => preview(id)}
              onBlur={() => preview(-1)}
              onMouseEnter={() => preview(id)}
              onMouseLeave={() => preview(-1)}
              onClick={() => choose(id)}
            >
              <i
                style={{
                  background: list.some(o => o.significant)
                    ? 'var(--signal)'
                    : 'var(--ink)',
                }}
              />
              {show && <span>{label}</span>}
            </button>
          )
        })}
      <CountryNews
        localSources={publishers?.get(countries[country]?.code)?.size ?? (publishers ? 0 : undefined)}
        chooseCity={target=>choose(country,target)}
        area={area} changeArea={changeArea}
        key={country + ':' + headline}
        latest={latest}
        sort={sort}
        inView={inView}
        switchTab={switchTab}
        pin={pin}
        save={save}
        rightClosed={rightClosed} hideView={hideView}
        folded={folded}
        fold={fold}
        headline={headline}
        openHeadline={openHeadline}
        hours={hours}
        asOf={asOf}
        city={city}
        allStories={news}
        stories={localNews!}
        visible={
          zoom >= 1.6
            ? [...visible]
            : pins
                .filter(
                  (p) => p.x >= 0 && p.x < w && p.y >= 104 && p.y < h - 88 && points[p.id].z > 0.12,
                )
                .map((p) => p.id)
        }
        capacity={mobile ? 3 : Math.max(1, Math.min(6, 1 + Math.floor((h - 450) / 88)))}
        crossOnly={crossOnly}
        toggleCross={toggleCross}
        highOnly={highOnly}
        toggleHigh={toggleHigh}
        localOnly={localOnly}
        toggleLocal={toggleLocal}
        country={country}
        choose={choose}
        hover={hover}
        preview={preview}
        section={section}
        filter={filter}
        mobile={mobile}
      />
    </>
  )
}
