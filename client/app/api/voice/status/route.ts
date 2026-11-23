import { genaiConfigured, genaiMode } from '@/lib/genaiServer'

export const runtime = 'nodejs'

/** Lets the client pick Gemini vs browser speech without exposing credentials. */
export async function GET() {
  const configured = genaiConfigured()
  const whisper = Boolean((process.env.GROQ_API_KEY ?? '').trim())
  return Response.json({
    // Whisper (Groq) is the most accurate for English / French: the client records and sends audio.
    stt: whisper ? 'whisper' : configured ? 'gemini' : 'browser',
    // Gemini voice only when asked for (VOICE_TTS=gemini): the free plan often refuses it
    // mid-reply, which switched to the browser voice in the middle of a sentence.
    tts: configured && process.env.VOICE_TTS === 'gemini' ? 'gemini' : 'browser',
    mode: genaiMode(),
  })
}
