import { NextRequest, NextResponse } from 'next/server'
import { genai, genaiConfigured, genaiMissingHint } from '@/lib/genaiServer'

// Speech-to-text via the Gemini SDK (Vertex AI or Developer API — see
// lib/genaiServer.ts). Audio is sent inline and Gemini returns a verbatim
// transcript. Credentials stay server-side, never shipped to the browser.
export const runtime = 'nodejs'

const STT_MODEL = process.env.GEMINI_STT_MODEL ?? 'gemini-3.5-flash'

/**
 * Whisper on Groq (free plan): fast and accurate for English and French, and it does not
 * depend on Gemini being available. Kinyarwanda stays on Gemini (Whisper has no RW model).
 */
async function transcribeWithWhisper(audioBase64: string, mimeType: string, lang?: string): Promise<string | null> {
  const key = (process.env.GROQ_API_KEY ?? '').trim()
  if (!key || lang === 'rw') return null
  try {
    const form = new FormData()
    const ext = mimeType.includes('webm') ? 'webm' : mimeType.includes('mp4') || mimeType.includes('m4a') ? 'm4a' : 'wav'
    form.append('file', new Blob([Buffer.from(audioBase64, 'base64')], { type: mimeType }), `speech.${ext}`)
    form.append('model', process.env.GROQ_STT_MODEL ?? 'whisper-large-v3-turbo')
    form.append('response_format', 'verbose_json')
    form.append('temperature', '0')
    if (lang === 'en' || lang === 'fr') form.append('language', lang)
    // Names people say in Kigali, so Whisper spells them right.
    form.append('prompt', 'Hello, can you locate me? Where am I? Kigali, Rwanda, AUCA, ULK, Kimironko, Remera, Nyamirambo, Kacyiru, Gishushu, Masoro, Kicukiro, Nyarutarama, KCC, bus, moto, restaurant, université.')
    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'User-Agent': 'ConnectRwandaAI/1.0' },
      body: form,
      signal: AbortSignal.timeout(20000),
    })
    if (!res.ok) {
      console.error('[transcribe] whisper HTTP', res.status, (await res.text()).slice(0, 200))
      return null
    }
    const data = (await res.json()) as {
      text?: string
      segments?: Array<{ text?: string; no_speech_prob?: number; avg_logprob?: number }>
    }
    // Whisper invents words from noise or from the assistant's own voice: keep only the
    // parts it is confident are speech.
    if (Array.isArray(data.segments) && data.segments.length) {
      const kept = data.segments.filter((seg) => (seg.no_speech_prob ?? 0) < 0.6 && (seg.avg_logprob ?? 0) > -1.0)
      return kept.map((seg) => (seg.text ?? '').trim()).join(' ').trim()
    }
    return (data.text ?? '').trim()
  } catch (e) {
    console.error('[transcribe] whisper failed:', e)
    return null
  }
}

export async function POST(req: NextRequest) {
  if (!genaiConfigured() && !(process.env.GROQ_API_KEY ?? '').trim()) {
    return NextResponse.json({ error: genaiMissingHint() }, { status: 501 })
  }
  let body: { audioBase64?: string; mimeType?: string; lang?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  const { audioBase64, mimeType, lang } = body
  if (!audioBase64) {
    return NextResponse.json({ error: 'Missing audioBase64' }, { status: 400 })
  }

  const whisper = await transcribeWithWhisper(audioBase64, mimeType ?? 'audio/wav', lang)
  if (whisper !== null) return NextResponse.json({ text: whisper, engine: 'whisper' })
  if (!genaiConfigured()) return NextResponse.json({ error: genaiMissingHint() }, { status: 501 })

  const hint =
    lang === 'rw'
      ? 'The speaker is using Kinyarwanda. Transcribe verbatim in Kinyarwanda with Latin letters. Do not translate into English. If the speech is French, transcribe in French.'
      : lang === 'en'
        ? 'The speaker is using English. Transcribe verbatim in English.'
        : 'The speaker is using French. Transcribe verbatim in French. Do not translate into English.'

  try {
    const res = await genai().models.generateContent({
      model: STT_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: mimeType ?? 'audio/wav', data: audioBase64 } },
            {
              text:
                `${hint} Return ONLY the transcript, with no quotes, labels, or commentary. ` +
                'If there is no clear speech, return an empty string.',
            },
          ],
        },
      ],
    })
    const text = (res.text ?? '').trim()
    return NextResponse.json({ text })
  } catch (e) {
    console.error('transcribe failed:', e)
    return NextResponse.json({ error: 'Transcription failed' }, { status: 502 })
  }
}
