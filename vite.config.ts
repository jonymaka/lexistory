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

      server.middlewares.use('/api/tts', async (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Method not allowed' })
          return
        }

        try {
          const { engine, text, voice, rate } = (await readJsonBody(req)) as {
            engine?: 'microsoft' | 'google'
            text?: string
            voice?: string
            rate?: number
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
            res.statusCode = 200
            res.setHeader('Content-Type', 'audio/mpeg')
            res.setHeader('Cache-Control', 'public, max-age=3600')
            res.end(audioBuffer)
            return
          }

          // Default: Microsoft Edge Free Neural TTS
          const msVoice = voice && voice.startsWith('en-') ? voice : 'en-US-AriaNeural'
          const tts = new MsEdgeTTS({ connectionTimeoutMs: 10000, synthesisTimeoutMs: 25000 })
          await tts.setMetadata(msVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3)

          const numericRate = typeof rate === 'number' ? rate : 0.95
          const { audioStream } = tts.toStream(cleanText, { rate: numericRate })
          const audioChunks: Buffer[] = []

          await new Promise<void>((resolve, reject) => {
            audioStream.on('data', (chunk: Buffer) => audioChunks.push(Buffer.from(chunk)))
            audioStream.on('end', () => resolve())
            audioStream.on('error', (err: Error) => reject(err))
          })

          tts.close()

          const audioBuffer = Buffer.concat(audioChunks)
          if (!audioBuffer.length) {
            sendJson(res, 502, { error: 'Empty audio returned from Microsoft TTS' })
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
