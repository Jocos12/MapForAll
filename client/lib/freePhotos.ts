/**
 * Real photos of well-known places from Wikipedia and Wikimedia Commons (free, no key).
 * A photo is used only when its page or file title clearly names the same place,
 * so a picture is never shown for the wrong place.
 */

import { createHmac, timingSafeEqual } from 'crypto'

const UA = 'ConnectRwandaAI/1.0 (https://github.com/Jocos12/MapForAll)'

function photoSecret(): string {
  return process.env.HODARI_SESSION_SECRET || 'connectrwanda-web-photo'
}

function sign(url: string): string {
  return createHmac('sha256', photoSecret()).update(url).digest('base64url').slice(0, 32)
}

/** A link to /api/web-photo that only this server can produce (not an open proxy). */
export function webPhotoUrl(url: string): string {
  return `/api/web-photo?u=${encodeURIComponent(url)}&s=${sign(url)}`
}

export function verifyWebPhoto(url: string, sig: string): boolean {
  const expected = Buffer.from(sign(url))
  const given = Buffer.from(sig)
  return expected.length === given.length && timingSafeEqual(expected, given)
}
const GENERIC = new Set([
  'the', 'of', 'and', 'de', 'du', 'des', 'la', 'le', 'les', 'kigali', 'rwanda', 'ltd', 'limited',
  'university', 'universite', 'college', 'school', 'hotel', 'restaurant', 'cafe', 'hospital', 'centre',
  'center', 'campus', 'market', 'masters', 'program', 'programme', 'branch', 'office', 'main',
])

/** Local acronyms people type, expanded to the official name. */
const ALIASES: Record<string, string> = {
  auca: 'Adventist University of Central Africa',
  ulk: 'Kigali Independent University ULK',
  kcc: 'Kigali Convention Centre',
  ughe: 'University of Global Health Equity',
  'cmu-africa': 'Carnegie Mellon University Africa',
  mku: 'Mount Kenya University',
  chuk: 'University Teaching Hospital of Kigali',
  kfh: 'King Faisal Hospital',
}

export function expandAliases(text: string): string {
  return text.replace(/\b[A-Za-z][A-Za-z-]{1,9}\b/g, (word) => {
    const full = ALIASES[word.toLowerCase()]
    return full && (word === word.toUpperCase() || word.length > 3) ? full : word
  })
}

function fold(text: string): string {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

function tokens(text: string): Set<string> {
  return new Set((fold(text).match(/[a-z0-9]+/g) ?? []).filter((w) => w.length >= 3 && !GENERIC.has(w)))
}

/** All distinctive words of the shorter name appear in the other one. */
export function samePlace(name: string, title: string): boolean {
  const a = tokens(name)
  const b = tokens(title)
  if (!a.size || !b.size) return false
  const [small, big] = a.size <= b.size ? [a, b] : [b, a]
  return [...small].every((w) => big.has(w))
}

async function getJson(url: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(5000) })
    return res.ok ? ((await res.json()) as Record<string, unknown>) : null
  } catch {
    return null
  }
}

type WikiPage = {
  index?: number
  title?: string
  thumbnail?: { source?: string }
  coordinates?: Array<{ lat?: number; lon?: number }>
  imageinfo?: Array<{ thumburl?: string; url?: string; mime?: string }>
}

function inRwanda(c?: { lat?: number; lon?: number }): boolean {
  return !!c && typeof c.lat === 'number' && typeof c.lon === 'number' && c.lat > -2.9 && c.lat < -1.0 && c.lon > 28.8 && c.lon < 31.0
}

/** Rwandan places named in a file title ("Kimironko Market, Kigali.jpg"). */
const RWANDA_WORDS = /\b(rwanda|kigali|kimironko|nyamirambo|remera|kacyiru|kicukiro|gisozi|nyarutarama|musanze|huye|rubavu|gisenyi|butare|ruhengeri|muhanga|rwamagana|nyanza|kibuye|karongi)\b/

function pagesOf(data: Record<string, unknown> | null): WikiPage[] {
  const pages = ((data?.query as { pages?: Record<string, WikiPage> } | undefined)?.pages) ?? {}
  return Object.values(pages).sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
}

type TavilyImage = string | { url?: string; description?: string }

/**
 * Photos published on the web (the place's own site, news, directories), found with
 * Tavily image search. Used only when Wikipedia / Commons have nothing. An image is
 * kept only when its link or description names the place.
 */
async function webImages(query: string, max: number, asTyped = ''): Promise<string[]> {
  const key = (process.env.TAVILY_API_KEY ?? '').trim()
  if (!key) return []
  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}`, 'User-Agent': UA },
      body: JSON.stringify({
        query: `${query} Rwanda photos`,
        search_depth: 'basic',
        include_images: true,
        include_image_descriptions: true,
        max_results: 5,
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return []
    const data = (await res.json()) as { images?: TavilyImage[] }
    // Words that name the place, including the acronym people use ("auca").
    const wanted = [...new Set([...tokens(query), ...tokens(asTyped)])]
    const out: string[] = []
    for (const item of data.images ?? []) {
      const url = typeof item === 'string' ? item : item.url ?? ''
      const text = fold(`${url} ${typeof item === 'string' ? '' : item.description ?? ''}`)
      if (!/^https:\/\//.test(url) || /\.svg(\?|$)|logo|icon|favicon|avatar/i.test(url)) continue
      if (wanted.length && !wanted.some((w) => text.includes(w))) continue
      if (!out.includes(url)) out.push(url)
      if (out.length >= max) break
    }
    return out
  } catch {
    return []
  }
}

type PhotoResult = { photoUrls: string[]; attribution: string }

// Results are kept on disk (.cache/place-photos.json) for 30 days, empty answers for 7,
// so each place costs at most one web search a month (Tavily free plan: 1,000 a month).
const CACHE_FILE = `${process.cwd()}/.cache/place-photos.json`
const FOUND_TTL_MS = 30 * 24 * 3600 * 1000
const EMPTY_TTL_MS = 7 * 24 * 3600 * 1000
let diskCache: Record<string, { at: number; r: PhotoResult }> | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null

async function loadCache(): Promise<Record<string, { at: number; r: PhotoResult }>> {
  if (diskCache) return diskCache
  try {
    const { readFile } = await import('fs/promises')
    diskCache = JSON.parse(await readFile(CACHE_FILE, 'utf8'))
  } catch {
    diskCache = {}
  }
  return diskCache!
}

function saveCacheSoon(): void {
  if (saveTimer) return
  saveTimer = setTimeout(async () => {
    saveTimer = null
    try {
      const { mkdir, writeFile } = await import('fs/promises')
      await mkdir(`${process.cwd()}/.cache`, { recursive: true })
      await writeFile(CACHE_FILE, JSON.stringify(diskCache ?? {}))
    } catch { /* cache is optional */ }
  }, 2000)
}

/** Up to `max` real photos and who they come from. Empty when no reliable photo exists. */
export async function freePlacePhotos(name: string, max = 4): Promise<PhotoResult> {
  const key = `${fold(name).trim()}|${max}`
  const cache = await loadCache()
  const hit = cache[key]
  if (hit && Date.now() - hit.at < (hit.r.photoUrls.length ? FOUND_TTL_MS : EMPTY_TTL_MS)) return hit.r
  // The card and the early prefetch ask at the same time: one lookup (and one web search) for both.
  let pending = inflight.get(key)
  if (!pending) {
    pending = lookupPlacePhotos(name, max).then((r) => {
      cache[key] = { at: Date.now(), r }
      saveCacheSoon()
      return r
    }).finally(() => inflight.delete(key))
    inflight.set(key, pending)
  }
  return pending
}

const inflight = new Map<string, Promise<PhotoResult>>()

async function lookupPlacePhotos(name: string, max: number): Promise<PhotoResult> {
  const query = expandAliases(name).trim()
  if (!query) return { photoUrls: [], attribution: '' }
  const urls: string[] = []
  const sources = new Set<string>()

  // The free sources are asked at the same time (about 1 s instead of 3 in a row).
  const wikiUrl = (lang: string) =>
    `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=5` +
    `&prop=pageimages|coordinates&piprop=thumbnail&pithumbsize=1000&gsrsearch=${encodeURIComponent(`${query} Rwanda`)}`
  const [wikiEn, wikiFr, commons] = await Promise.all([
    getJson(wikiUrl('en')),
    getJson(wikiUrl('fr')),
    getJson(
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20` +
        `&prop=imageinfo&iiprop=url|mime&iiurlwidth=1000&gsrsearch=${encodeURIComponent(query)}`,
    ),
  ])
  for (const data of [wikiEn, wikiFr]) {
    // Only a page about this very place in Rwanda (its coordinates are in Rwanda): an article
    // about a church denomination or a chain must not lend its photo to a local branch.
    const hit = pagesOf(data).find((p) => p.thumbnail?.source && samePlace(query, p.title ?? '') && inRwanda(p.coordinates?.[0]))
    if (hit?.thumbnail?.source) {
      urls.push(hit.thumbnail.source)
      sources.add('Wikipedia')
      break
    }
  }

  for (const page of pagesOf(commons)) {
    if (urls.length >= max) break
    const info = page.imageinfo?.[0]
    const title = (page.title ?? '').replace(/^File:/, '').replace(/\.(jpe?g|png|webp)$/i, '')
    if (!info || !/^image\/(jpeg|png|webp)$/.test(info.mime ?? '')) continue
    if (!samePlace(query, title) || ![...tokens(query)].every((w) => tokens(title).has(w))) continue
    // The file must also say it is in Rwanda, unless the name already does.
    if (!RWANDA_WORDS.test(fold(title)) && !RWANDA_WORDS.test(fold(query))) continue
    const url = info.thumburl || info.url
    if (url && !urls.includes(url)) {
      urls.push(url)
      sources.add('Wikimedia Commons')
    }
  }
  if (!urls.length) {
    const web = await webImages(query, max, name)
    if (web.length) {
      urls.push(...web.map(webPhotoUrl))
      sources.add('photos from the web')
    }
  }
  return { photoUrls: urls.slice(0, max), attribution: [...sources].join(' · ') }
}
