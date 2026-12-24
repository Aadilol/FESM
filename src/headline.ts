import type { Story } from './topics.ts'

const social = (source: Story['source']) => source === 'Bluesky' || source === 'Mastodon'
const promotion = /\b(?:sponsored post|affiliate link|use (?:my|our) code|limited[- ]time offer|coupon code|promo code|buy now|free shipping|betting tips|payday loans?)\b/i

export function cleanHeadline(story: Story) {
  let title = story.title.replace(/\s+/g, ' ').trim()
  if (social(story.source)) {
    title = title.replace(/https?:\/\/\S+/g, '').replace(/(?:\s+#\s?[\p{L}\d_]+)+$/u, '').trim()
  }
  if (story.source === 'GitHub') {
    const separator = title.indexOf(' — ')
    if (separator > 0) {
      const name = title.slice(0, separator).split('/').at(-1)
      title = name + ' — ' + title.slice(separator + 3)
    }
  }
  return title
}

// Short titles and names often carry little language evidence. Only reject clear mismatches.
export function likelyNonEnglish(title: string) {
  const letters = title.match(/\p{L}/gu) ?? []
  if (letters.length >= 6 && letters.filter(letter => /\p{Script=Latin}/u.test(letter)).length < letters.length * .65) return true
  const text = title.toLowerCase()
  if ((text.match(/[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/g)?.length ?? 0) >= 3) return true
  const english = text.match(/\b(the|this|with|how|for|from|about|what|why|and|your|their|into|is|are|was|has|have|will|of|to)\b/g)?.length ?? 0
  const other = text.match(/\b(cómo|como|qué|guía|una|los|las|del|para|por|uma|você|não|avec|dans|une|pour|comment|les|sans|und|eine|einen|für|diese|wie|yang|dengan|untuk|adalah)\b/g)?.length ?? 0
  return other >= 3 && other >= english + 2
}

export function headlineQuality(story: Story, title = cleanHeadline(story)) {
  if (!title || likelyNonEnglish(title) || promotion.test(title)) return 0
  const words = title.match(/[\p{L}\d]+/gu)?.length ?? 0
  if (social(story.source) && /^(?:good morning|happy holidays|merry christmas|just checking in)\b/i.test(title)) return .2
  if ((story.source === 'DEV' || story.source === 'GitHub') &&
      /\b(?:best|top \d+|we compared)\b.*\b(?:providers|generators|alternatives|discounts)\b/i.test(title)) return .25
  if (words < 4 || story.source === 'GitHub' && !title.includes(' — ')) return .2
  if (social(story.source)) return title.length > 200 ? .25 : .65
  if (story.source === 'GitHub') return title.length > 155 ? .3 : .65
  return title.length > 175 ? .65 : 1
}

const headlineFiller = new Set([
  'the', 'and', 'for', 'from', 'with', 'that', 'this', 'over', 'into', 'says', 'said',
  'another', 'agree', 'agrees', 'agreed', 'will', 'would', 'could', 'about', 'after',
])

export function headlineTerms(title: string) {
  const withoutAttribution = title.replace(/,\s*[^,]+\s+says\s*$/i, '')
  const words = withoutAttribution.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? []
  return new Set(words.filter(word => !headlineFiller.has(word))
    .map(word => word.replace(/^extend(?:ed|s|ing)$/, 'extend')))
}

export function sameHeadline(a: Set<string>, b: Set<string>) {
  const overlap = [...a].filter(word => b.has(word)).length
  return overlap >= 4 && overlap / Math.min(a.size, b.size) >= .72
}
