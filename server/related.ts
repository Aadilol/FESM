import type { Conversation } from '../src/topics.ts'

type Report = {event:string; title:string; published:number}
const terms = (text:string) => new Set(text.toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? [])
const shared = (a:Set<string>, b:Set<string>) => [...a].filter(word => b.has(word)).length

// Require corroboration from two posts. Never merge inferred links into the event ledger.
export async function linkEvents(groups:Conversation[], reports:Report[], vectors:Map<string,Float32Array>,
  embed:(rows:Report[]) => Promise<Map<string,Float32Array>>) {
  const candidates = groups.map(group => ({group, posts:group.stories.map(post =>
    ({words:terms(post.title), vector:vectors.get(post.title)}))}))
  const pairs = reports.flatMap(report => {
    const words = terms(report.title)
    const matches = candidates.filter(({posts}) => posts.some(p => shared(words,p.words) >= 2))
    return matches.length ? [{report,matches}] : []
  })
  if (!pairs.length) return
  const encoded = await embed(pairs.map(pair => pair.report))
  const best = new Map<string,{score:number;group:Conversation}>()
  for (const {report,matches} of pairs) {
    const v = encoded.get(report.title)
    if (!v) continue
    for (const {group,posts} of matches) {
      const scores = posts.flatMap(({vector}) => vector ?
        [vector.reduce((sum,x,i) => sum + x*v[i], 0)] : []).sort((a,b) => b-a)
      if (scores.length < 2 || scores[0] < .78 || scores[1] < .62) continue
      const score = scores[0]+scores[1]
      if (score > (best.get(report.event)?.score ?? 0)) best.set(report.event,{score,group})
    }
  }
  for (const [id,{group}] of best) (group.relatedEvents ??= []).push(id)
}
