import { genaiConfigured, genaiMode } from '@/lib/genaiServer'

export const runtime = 'nodejs'

/** Lets the client pick Gemini vs browser speech without exposing credentials. */
export async function GET() {
  const configured = genaiConfigured()
  const whisper = Boolean((process.env.GROQ_API_KEY ?? '').trim())
  return Response.json({
    // Whisper (Groq) is the most accurate for English / French: the client records and sends audio.
    stt: whisper ? 'whisper' : configured ? 'gemini' : 'browser',
    tts: configured ? 'gemini' : 'browser',
    mode: genaiMode(),
  })
}
