import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts'
import * as googleTTS from 'google-tts-api'

async function readJsonBody(req: NodeJS.ReadableStream): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.from(chunk as Buffer | string))
  }
  const rawBody = Buffer.concat(chunks).toString('utf-8')
  return JSON.parse(rawBody || '{}') as Record<string, unknown>
}

function sendJson(
  res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (s: string) => void },
  status: number,
  body: Record<string, unknown>,
) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

function llmProxyPlugin(): Plugin {
  return {
    name: 'llm-proxy-plugin',
    configureServer(server) {
      server.middlewares.use('/api/llm-proxy', async (req, res) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
          res.end()
          return
        }

        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Method not allowed' })
          return
        }

        try {
          const { baseUrl, apiKey, payload } = (await readJsonBody(req)) as {
            baseUrl: string
            apiKey?: string
            payload: Record<string, unknown>
          }

          if (!baseUrl || typeof baseUrl !== 'string') {
            sendJson(res, 400, { error: 'Missing baseUrl' })
            return
          }

          const normalizedBase = baseUrl.trim().replace(/\/+$/, '')
          const endpoint = normalizedBase.endsWith('/chat/completions')
            ? normalizedBase
            : `${normalizedBase}/chat/completions`

          const parsed = new URL(endpoint)
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            sendJson(res, 400, { error: 'Only http/https endpoints are supported' })
            return
          }

          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
          }
          if (apiKey && apiKey.trim()) {
            headers['Authorization'] = `Bearer ${apiKey.trim()}`
          }

          const upstream = await fetch(endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
          })

          const text = await upstream.text()
          res.statusCode = upstream.status
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(text)
        } catch (err) {
          sendJson(res, 502, {
            error: err instanceof Error ? err.message : 'Proxy request failed',
          })
        }
      })

      server.middlewares.use('/api/llm-models', async (req, res) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
          res.end()
          return
        }

        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Method not allowed' })
          return
        }

        try {
          const { baseUrl, apiKey } = (await readJsonBody(req)) as {
            baseUrl: string
            apiKey?: string
          }

          if (!baseUrl || typeof baseUrl !== 'string') {
            sendJson(res, 400, { error: 'Missing baseUrl' })
            return
          }

          const normalizedBase = baseUrl
            .trim()
            .replace(/\/+$/, '')
            .replace(/\/chat\/completions$/, '')
          const endpoint = normalizedBase.endsWith('/models')
            ? normalizedBase
            : `${normalizedBase}/models`

          const parsed = new URL(endpoint)
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            sendJson(res, 400, { error: 'Only http/https endpoints are supported' })
            return
          }

          const headers: Record<string, string> = {}
          if (apiKey && apiKey.trim()) {
            headers['Authorization'] = `Bearer ${apiKey.trim()}`
          }

          const upstream = await fetch(endpoint, {
            method: 'GET',
            headers,
          })

          const text = await upstream.text()
          res.statusCode = upstream.status
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(text)
        } catch (err) {
          sendJson(res, 502, {
            error: err instanceof Error ? err.message : 'Failed to fetch models',
          })
        }
      })

      server.middlewares.use('/api/tts', async (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Method not allowed' })
          return
        }

        try {
          const { engine, text, voice, rate, withTimestamps } = (await readJsonBody(req)) as {
            engine?: 'microsoft' | 'google'
            text?: string
            voice?: string
            rate?: number
            withTimestamps?: boolean
          }

          const cleanText = (text ?? '').trim()
          if (!cleanText) {
            sendJson(res, 400, { error: 'Missing text' })
            return
          }

          if (engine === 'google') {
            const lang = voice === 'en-GB' ? 'en-GB' : 'en-US'
            const slow = typeof rate === 'number' && rate <= 0.8
            const results = await googleTTS.getAllAudioBase64(cleanText, {
              lang,
              slow,
              host: 'https://translate.google.com',
              timeout: 10000,
            })
            const buffers = results.map((item) => Buffer.from(item.base64, 'base64'))
            const audioBuffer = Buffer.concat(buffers)
            if (withTimestamps) {
              sendJson(res, 200, {
                engine: 'google',
                audioBase64: audioBuffer.toString('base64'),
                mimeType: 'audio/mpeg',
                words: [],
              })
              return
            }
            res.statusCode = 200
            res.setHeader('Content-Type', 'audio/mpeg')
            res.setHeader('Cache-Control', 'public, max-age=3600')
            res.end(audioBuffer)
            return
          }

          // Default: Microsoft Edge Free Neural TTS
          const msVoice = voice && voice.startsWith('en-') ? voice : 'en-US-AriaNeural'
          const tts = new MsEdgeTTS({ connectionTimeoutMs: 10000, synthesisTimeoutMs: 25000 })
          await tts.setMetadata(
            msVoice,
            OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
            withTimestamps ? { wordBoundaryEnabled: true } : undefined,
          )

          const numericRate = typeof rate === 'number' ? rate : 1.0
          const { audioStream, metadataStream } = tts.toStream(cleanText, { rate: numericRate })
          const audioChunks: Buffer[] = []
          const metaMessages: string[] = []

          if (metadataStream) {
            metadataStream.on('data', (chunk: Buffer) => {
              metaMessages.push(chunk.toString('utf-8'))
            })
            metadataStream.on('error', () => {
              /* ignore metadata errors so audio can still succeed */
            })
          }

          await new Promise<void>((resolve, reject) => {
            audioStream.on('data', (chunk: Buffer) => audioChunks.push(Buffer.from(chunk)))
            audioStream.on('end', () => resolve())
            audioStream.on('error', (err: Error) => reject(err))
          })

          metadataStream?.removeAllListeners('data')
          tts.close()

          const audioBuffer = Buffer.concat(audioChunks)
          if (!audioBuffer.length) {
            sendJson(res, 502, { error: 'Empty audio returned from Microsoft TTS' })
            return
          }

          if (withTimestamps) {
            // Map Edge WordBoundary offsets (100ns ticks) to whitespace-separated word spans
            const spans = Array.from(cleanText.matchAll(/\S+/g)).map((m, idx) => ({
              word: m[0],
              index: idx,
              startChar: m.index ?? 0,
              endChar: (m.index ?? 0) + m[0].length,
            }))
            const events: Array<{ start: number; end: number; text: string }> = []
            for (const msg of metaMessages) {
              try {
                const parsed = JSON.parse(msg) as {
                  Metadata?: Array<{
                    Type?: string
                    Data?: { Offset?: number; Duration?: number; text?: { Text?: string } }
                  }>
                }
                for (const item of parsed.Metadata ?? []) {
                  if (item.Type === 'WordBoundary' && item.Data) {
                    const offset = Number(item.Data.Offset ?? 0) / 1e7
                    const duration = Number(item.Data.Duration ?? 0) / 1e7
                    const wText = item.Data.text?.Text ?? ''
                    if (
                      Number.isFinite(offset) &&
                      Number.isFinite(duration) &&
                      duration > 0 &&
                      wText
                    ) {
                      events.push({ start: offset, end: offset + duration, text: wText })
                    }
                  }
                }
              } catch {
                /* Skip malformed metadata frames and continue. */
              }
            }

            const words: Array<{ word: string; index: number; start: number; end: number }> = []
            let cursor = 0
            const lowerText = cleanText.toLowerCase()
            for (const ev of events) {
              const pos = lowerText.indexOf(ev.text.toLowerCase(), cursor)
              if (pos < 0) continue
              cursor = pos + ev.text.length
              const span = spans.find((s) => pos < s.endChar && cursor > s.startChar)
              if (!span) continue
              const existing = words.find((w) => w.index === span.index)
              if (existing) {
                existing.start = Math.min(existing.start, ev.start)
                existing.end = Math.max(existing.end, ev.end)
              } else {
                words.push({
                  word: span.word,
                  index: span.index,
                  start: Number(ev.start.toFixed(3)),
                  end: Number(ev.end.toFixed(3)),
                })
              }
            }

            sendJson(res, 200, {
              engine: 'microsoft',
              audioBase64: audioBuffer.toString('base64'),
              mimeType: 'audio/mpeg',
              words,
            })
            return
          }

          res.statusCode = 200
          res.setHeader('Content-Type', 'audio/mpeg')
          res.setHeader('Cache-Control', 'public, max-age=3600')
          res.end(audioBuffer)
        } catch (err) {
          sendJson(res, 502, {
            error: err instanceof Error ? err.message : 'TTS synthesis failed',
          })
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), llmProxyPlugin()],
  server: {
    port: 5173,
    open: false,
  },
})
