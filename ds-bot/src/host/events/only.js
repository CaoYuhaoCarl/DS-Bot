// `only`: the words that let what a watch sees through. In a busy place, a repository's issues or a
// mailbox, everything would wake the Bot, one whole turn each time, and most of it is not its
// business. What has none of the words wakes nobody. It is set aside on the watch (`aside`), and
// its title comes along with the next thing that wakes the Bot: this watch, or its own look
// (initiative.js). So a word too few makes something late and never loses it.
import { sanitizeFrameField } from './envelope.js'

// The parameter of the `watch` tool.
export const ONLY_PARAM = { type: 'array', items: { type: 'string' }, description: 'Wake only for what has one of these words in its title, text, author or labels. For a place where much comes in that is not your business, such as the issues of a busy repository or a mailbox: give every word people use for yours, in each language they write there. The rest wakes nobody and is not lost: you get its titles with the next thing that wakes you.' }

// How many titles one message brings along. Of older ones only the number is told.
export const ASIDE_KEPT = 100
const TITLE_MAX = 160
const STARTS_LATIN = /^[a-z0-9]/
const LATIN = /[a-z0-9]/

// Several words in one entry are several words.
export const wordsOf = raw => [...new Set([raw].flat()
  .filter(entry => typeof entry === 'string')
  .flatMap(entry => entry.toLowerCase().split(/[,，、;；\n]/))
  .map(word => word.trim()).filter(Boolean))]

// A Latin word counts from its start on, so "ios" is not found in "scenarios". Other scripts do not
// put spaces between words, so there it counts anywhere.
function hasWord(text, word) {
  const latin = STARTS_LATIN.test(word)
  for (let at = text.indexOf(word); at !== -1; at = text.indexOf(word, at + 1)) {
    if (!latin || at === 0 || !LATIN.test(text[at - 1])) return true
  }
  return false
}

export function getsThrough(only, event) {
  if (!Array.isArray(only) || only.length === 0) return true
  const text = [event.title, event.summary, event.body, event.source?.actor, ...(Array.isArray(event.meta?.labels) ? event.meta.labels : [])]
    .filter(part => typeof part === 'string').join('\n').toLowerCase()
  return only.some(word => hasWord(text, word))
}

// `items`: { n, id, key, title }, oldest first. `older`: the `n` of those pushed out. `n` only ever
// grows, over all watches, and is not below the time of the event. So whatever a message told of is
// what has no higher `n` than the highest it saw, no matter what came or went since.
let last = 0
const newest = aside => Math.max(aside?.items.at(-1)?.n ?? 0, aside?.older.at(-1) ?? 0)
const orNothing = aside => (aside.items.length === 0 && aside.older.length === 0 ? undefined : aside)

export const cleanAside = raw => orNothing({
  items: (Array.isArray(raw?.items) ? raw.items : [])
    .filter(item => Number.isSafeInteger(item?.n) && [item.id, item.key, item.title].every(part => typeof part === 'string'))
    .map(({ n, id, key, title }) => ({ n, id, key, title })),
  older: (Array.isArray(raw?.older) ? raw.older : []).filter(Number.isSafeInteger),
})

// What an event is about. One that only names where it comes from, as a folder does and a sender
// that gives no thread, is about something else each time.
const keyOf = ({ entityKey, source, id, title }) => String(entityKey && ![source?.id, `${source?.kind}:${source?.id}`].includes(entityKey) ? entityKey : id || title)

// The latest word on each thing.
export function putAside(aside, event, kept = ASIDE_KEPT) {
  last = Math.max(last + 1, newest(aside) + 1, event.time ?? 0)
  const key = keyOf(event)
  const items = [...(aside?.items ?? []).filter(item => item.key !== key), { n: last, id: String(event.id), key, title: sanitizeFrameField(event.summary || event.title || event.eventType, TITLE_MAX) }]
  const out = items.splice(0, Math.max(0, items.length - kept))
  return { items, older: [...aside?.older ?? [], ...out.map(({ n }) => n)] }
}

// What is left once the event itself has come. Something newer about the same thing stays.
export function withoutEvent(aside, event) {
  const key = keyOf(event)
  const has = item => item.key === key && (item.id === String(event.id) || item.n <= (event.time ?? Infinity))
  return aside?.items.some(has) ? orNothing({ ...aside, items: aside.items.filter(item => !has(item)) }) : aside
}

// What is left once `shown` was told.
export function sinceTold(aside, shown) {
  const upTo = newest(shown)
  return aside && orNothing({ items: aside.items.filter(({ n }) => n > upTo), older: aside.older.filter(n => n > upTo) })
}

export const asideCount = aside => (aside?.items.length ?? 0) + (aside?.older.length ?? 0)

export const asideLines = aside => [
  ...aside.items.map(({ title }) => `- ${title}`),
  ...(aside.older.length > 0 ? [`- and ${aside.older.length} older`] : []),
]
