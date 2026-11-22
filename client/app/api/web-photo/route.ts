import { NextRequest, NextResponse } from 'next/server'
import { verifyWebPhoto } from '@/lib/freePhotos'

const MAX_BYTES = 6 * 1024 * 1024

/**
 * Serves a web photo found for a place (Tavily image search) from our own origin, so the
 * browser can show it. Only links signed by this server are fetched: this is not an open proxy.
 */
export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get('u') ?? ''
  const sig = req.nextUrl.searchParams.get('s') ?? ''
  if (!url.startsWith('https://') || !verifyWebPhoto(url, sig)) {
    return new NextResponse(null, { status: 403 })
  }
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ConnectRwandaAI/1.0 (https://github.com/Jocos12/MapForAll)', Accept: 'image/*' },
      signal: AbortSignal.timeout(8000),
      redirect: 'follow',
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
