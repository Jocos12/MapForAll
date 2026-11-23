import { NextRequest, NextResponse } from 'next/server'
import { freePlacePhotos, verifyWebPhoto } from '@/lib/freePhotos'

const MAX_BYTES = 6 * 1024 * 1024
const cache = new Map<string, { at: number; url: string | null }>()
const TTL_MS = 6 * 60 * 60 * 1000

/**
 * The first real photo of a named place (Wikipedia, Commons, or the web), served as an
 * image from our own origin. The assistant uses it for the place someone asked for by name.
 * 404 when no reliable photo exists: the card then shows its category illustration.
 */
export async function GET(req: NextRequest) {
  const name = (req.nextUrl.searchParams.get('name') ?? '').trim().slice(0, 160)
  if (name.length < 2) return new NextResponse(null, { status: 400 })
  const key = name.toLowerCase()
  let hit = cache.get(key)
  if (!hit || Date.now() - hit.at > TTL_MS) {
    // Same lookup (and cache) as the place panel: one web search per place, not two.
    const found = await freePlacePhotos(name, 4)
    hit = { at: Date.now(), url: found.photoUrls[0] ?? null }
    cache.set(key, hit)
    if (cache.size > 300) cache.delete(cache.keys().next().value as string)
  }
  if (!hit.url) return new NextResponse(null, { status: 404 })

  let source = hit.url
  if (source.startsWith('/api/web-photo')) {
    const params = new URL(source, 'http://local').searchParams
    const original = params.get('u') ?? ''
    if (!verifyWebPhoto(original, params.get('s') ?? '')) return new NextResponse(null, { status: 404 })
    source = original
  }
  try {
    const res = await fetch(source, {
      headers: { 'User-Agent': 'ConnectRwandaAI/1.0 (https://github.com/Jocos12/MapForAll)', Accept: 'image/*' },
      signal: AbortSignal.timeout(8000),
    })
    const type = res.headers.get('content-type') ?? ''
    if (!res.ok || !type.startsWith('image/') || type.includes('svg')) return new NextResponse(null, { status: 404 })
    const body = await res.arrayBuffer()
    if (body.byteLength > MAX_BYTES) return new NextResponse(null, { status: 413 })
    return new NextResponse(body, {
      headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' },
    })
  } catch {
    return new NextResponse(null, { status: 502 })
  }
}
