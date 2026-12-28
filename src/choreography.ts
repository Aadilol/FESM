import { headlineTerms, sameHeadline } from './headline.ts'
import type { Entry } from './Card.tsx'

export const blend = (from:number, to:number, progress:number) => from + (to-from)*progress

export const readingTime = 8000
export const swapInterval = 1500

// Only change one slot. Preserve stories already on the board, including
// when the rankings change while images are being loaded.
export function nextDeck(current:Entry[], wanted:Entry[], since:Map<string,number>) {
  const retained = new Map(wanted.map(entry => [entry.post.url,entry]))
  const occupied = new Set(current.map(entry => entry.post.url))
  const next = current.map(entry => retained.get(entry.post.url) ?? entry)
  const vacancies = current.map((entry,i) => ({i, started:since.get(entry.post.url) ?? 0}))
    .filter(({i}) => !retained.has(current[i].post.url))
    .sort((a,b) => a.started-b.started)
  const additions = wanted.filter(entry => !occupied.has(entry.post.url))
  if (!vacancies.length) {
    if (!additions.length) return
    return {cards:[...next,additions[0]], earliest:0}
  }
  for (const {i,started} of vacancies) {
    if (!additions.length) {
      next.splice(i,1)
    } else {
      const replacement = additions.slice()
        .sort((a,b) => Math.abs(wanted.indexOf(a)-i) - Math.abs(wanted.indexOf(b)-i))
        .find(entry => {
          const words = headlineTerms(entry.post.title)
          return !current.some((old,j) => j !== i && sameHeadline(words,headlineTerms(old.post.title)))
        })
      if (!replacement) continue
      next[i] = replacement
    }
    return {cards:next, earliest:started+readingTime}
  }
}

export function panelSpace(w:number, left:number, right:number) {
  return {
    left: blend(Math.min(312,w*.25),64,left),
    right: blend(Math.min(328,w*.25),64,right),
    any: Math.max(left,right),
    both: Math.min(left,right),
  }
}
