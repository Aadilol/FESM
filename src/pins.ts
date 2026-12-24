import { reportKey, type NewsReport } from './news.ts'
import type { Conversation, Snapshot, Story } from './topics.ts'

type PinBase = { id:string; through:number }
export type StoryPin = PinBase & { kind:'story'; seed:string; report:NewsReport }
export type ConversationPin = PinBase & { kind:'conversation'; key:string; title:string; last:Story }
export type Pin = StoryPin | ConversationPin
export type PinRow =
  | { pin:StoryPin; report:NewsReport; current:boolean; change:string | undefined }
  | { pin:ConversationPin; group?:Conversation; change:string | undefined }

const webUrl = (url:unknown): url is string => typeof url === 'string' && /^https?:\/\//i.test(url)
export function readPins(raw:string|null):Pin[] {
  try {
    const saved:unknown = JSON.parse(raw ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved.filter((pin):pin is Pin => {
      if (typeof pin?.id !== 'string' || !Number.isSafeInteger(pin.through) || pin.through < 0) return false
      if (pin.kind === 'story') {
        const item = pin.report
        return webUrl(pin.seed) && webUrl(item?.url) && typeof item.title === 'string' &&
          typeof item.source === 'string' && typeof item.code === 'string' &&
          Number.isSafeInteger(item.published) && Number.isSafeInteger(item.seen)
      }
      return pin.kind === 'conversation' && typeof pin.key === 'string' && typeof pin.title === 'string' &&
        webUrl(pin.last?.url) && Number.isSafeInteger(pin.last.published)
    })
  } catch {
    return []
  }
}

export function sameStory(pin:StoryPin, report:NewsReport) {
  const url = reportKey(report.url)
  return (!!report.eventId && report.eventId === pin.report.eventId) ||
    url === pin.seed || url === reportKey(pin.report.url)
}

export function newStoryPin(report:NewsReport, at:number):StoryPin {
  const seed = reportKey(report.url)
  return {id:'story:'+seed, kind:'story', seed, report, through:at}
}

export function newestPost(group:Conversation, at:number) {
  return group.stories.reduce<Story|undefined>((latest,post) =>
    post.published <= at && (!latest || post.published > latest.published) ? post : latest, undefined)
}

function observed(report:NewsReport) {
  return Math.max(report.published, report.seen, report.observed ?? 0)
}

export function resolvePins(pins:Pin[], snapshot:Snapshot):PinRow[] {
  const byUrl = new Map<string,NewsReport>()
  const events = new Map<string,NewsReport[]>()
  for (const report of snapshot.news ?? []) {
    if (observed(report) > snapshot.asOf) continue
    byUrl.set(reportKey(report.url),report)
    if (!report.eventId) continue
    const group = events.get(report.eventId) ?? []
    group.push(report)
    events.set(report.eventId,group)
  }
  const conversations = new Map(snapshot.discovery.groups.map(group => [group.key,group]))
  return pins.map(pin => {
    if (pin.kind === 'conversation') {
      const group = conversations.get(pin.key)
      const latest = group && newestPost(group,snapshot.discovery.asOf || snapshot.asOf)
      return {pin,group,change:latest && latest.published > pin.through ? 'New activity' : undefined}
    }
    const original = byUrl.get(pin.seed) ?? byUrl.get(reportKey(pin.report.url))
    const eventId = original?.eventId ?? pin.report.eventId
    const reports = (eventId && events.get(eventId)) || (original ? [original] : [])
    const latest = reports.reduce<NewsReport|undefined>((best,report) =>
      !best || report.published > best.published ? report : best, undefined)
    const newer = new Set(reports.filter(report => observed(report) > pin.through).map(report => reportKey(report.url))).size
    return {pin,report:latest ?? pin.report,current:!!latest,
      change:eventId && newer ? newer + (newer === 1 ? ' new report' : ' new reports') : undefined}
  })
}

export function refreshPins(rows:PinRow[],snapshot:Snapshot) {
  return rows.map(row => {
    if ('report' in row) {
      const {pin,report,current} = row
      return current && (report.url !== pin.report.url || report.eventId !== pin.report.eventId)
        ? {...pin,report} : pin
    }
    const {pin,group} = row
    if (!group) return pin
    const last = newestPost(group,snapshot.asOf)
    return last && (last.published > pin.last.published || group.name !== pin.title)
      ? {...pin,last:last.published >= pin.last.published ? last : pin.last,title:group.name} : pin
  })
}
