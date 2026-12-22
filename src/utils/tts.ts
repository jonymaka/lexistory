import type {
  AudioPlaybackSource,
  AudioWordTiming,
  SpeechRate,
  TtsConfig,
} from '../types'
import { GOOGLE_VOICES, MICROSOFT_VOICES } from '../data/presets'

export const DEFAULT_TTS_CONFIG: TtsConfig = {
  engine: 'microsoft',
  voice: 'en-US-AriaNeural',
}

export const SPEECH_RATES: readonly SpeechRate[] = [0.8, 1.0, 1.2] as const

export type TTSOwner = 'reader' | 'wordcard' | 'default'

export interface TTSEvent {
  type: 'start' | 'end' | 'word' | 'paragraph' | 'pause' | 'resume' | 'error' | 'source'
  owner: TTSOwner
  source?: AudioPlaybackSource
  wordIndex?: number
  paragraphIndex?: number
  localWordIndex?: number
  word?: string
  error?: string
}

type TTSEventCallback = (event: TTSEvent) => void

interface SynthesizedParagraph {
  url: string
  words: AudioWordTiming[]
  source: 'microsoft' | 'google'
}

const synthesizedCache = new Map<string, SynthesizedParagraph>()
const MAX_CACHE_SIZE = 40

function setCachedParagraph(key: string, value: SynthesizedParagraph): void {
  synthesizedCache.set(key, value)
  if (synthesizedCache.size > MAX_CACHE_SIZE) {
    const oldestKey = synthesizedCache.keys().next().value
    if (oldestKey) {
      const old = synthesizedCache.get(oldestKey)
      if (old) URL.revokeObjectURL(old.url)
      synthesizedCache.delete(oldestKey)
    }
  }
}

function base64ToBlobUrl(base64: string, mimeType = 'audio/mpeg'): string {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  const blob = new Blob([bytes], { type: mimeType })
  return URL.createObjectURL(blob)
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length
}

function parseWordBoundaries(text: string): Array<{ word: string; start: number; end: number; index: number }> {
  const result: Array<{ word: string; start: number; end: number; index: number }> = []
  const matches = text.matchAll(/\S+/g)
  let index = 0
  for (const m of matches) {
    const start = m.index ?? 0
    result.push({ word: m[0], start, end: start + m[0].length, index })
    index += 1
  }
  return result
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

let currentConfig: TtsConfig = { ...DEFAULT_TTS_CONFIG }

export function setTtsConfig(config: TtsConfig): void {
  currentConfig = { ...config }
}

export function getTtsConfig(): TtsConfig {
  return currentConfig
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && ('Audio' in window || 'speechSynthesis' in window)
}

function pickEnglishBrowserVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null
  const voices = window.speechSynthesis.getVoices()
  const preferredNames = [
    'Microsoft Aria',
    'Google US English',
    'Google UK English Female',
    'Samantha',
    'Daniel',
    'Karen',
  ]
  for (const name of preferredNames) {
    const match = voices.find((v) => v.name.includes(name))
    if (match) return match
  }
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith('en-us')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
    null
  )
}

async function fetchSynthesizedParagraph(
  text: string,
  engine: 'microsoft' | 'google',
  voice: string,
  signal: AbortSignal,
): Promise<SynthesizedParagraph> {
  const cacheKey = `${engine}|${voice}|ts|${text}`
  const cached = synthesizedCache.get(cacheKey)
  if (cached) return cached

  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      engine,
      voice,
      text,
      rate: 1.0, // Always synthesize at 1.0x so HTMLAudioElement.playbackRate scales timestamps smoothly
      withTimestamps: true,
    }),
  })

  if (!res.ok) throw new Error(`TTS HTTP ${res.status}`)
  const data = (await res.json()) as {
    engine?: string
    audioBase64?: string
    mimeType?: string
    words?: AudioWordTiming[]
  }
  if (!data.audioBase64) throw new Error('Empty audio payload')

  const url = base64ToBlobUrl(data.audioBase64, data.mimeType || 'audio/mpeg')
  const words = Array.isArray(data.words)
    ? data.words.filter(
        (w) =>
          Number.isFinite(w.start) &&
          Number.isFinite(w.end) &&
          w.end > w.start &&
          Number.isInteger(w.index),
      )
    : []

  const entry: SynthesizedParagraph = { url, words, source: engine }
  setCachedParagraph(cacheKey, entry)
  return entry
}

function getOnlineEngineOrder(cfg: TtsConfig): Array<{ engine: 'microsoft' | 'google'; voice: string }> {
  if (cfg.engine === 'google') {
    return [
      { engine: 'google', voice: cfg.voice || GOOGLE_VOICES[0].id },
      { engine: 'microsoft', voice: MICROSOFT_VOICES[0].id },
    ]
  }
  if (cfg.engine === 'microsoft') {
    return [
      { engine: 'microsoft', voice: cfg.voice || MICROSOFT_VOICES[0].id },
      { engine: 'google', voice: GOOGLE_VOICES[0].id },
    ]
  }
  // Browser explicitly selected -> no online engines
  return []
}

class ContinuousTTSService {
  private listeners = new Set<TTSEventCallback>()
  private activeAudio: HTMLAudioElement | null = null
  private activeController: AbortController | null = null
  private activeFrame: number | null = null
  private runId = 0
  private owner: TTSOwner | null = null
  private source: AudioPlaybackSource | null = null
  private isPlaying = false
  private isPaused = false
  private rate: SpeechRate = 1.0
  private currentWordIndex = -1
  private currentParagraphIndex = -1

  subscribe(callback: TTSEventCallback): () => void {
    this.listeners.add(callback)
    return () => {
      this.listeners.delete(callback)
    }
  }

  private emit(event: TTSEvent): void {
    this.listeners.forEach((cb) => cb(event))
  }

  getRate(): SpeechRate {
    return this.rate
  }

  setRate(nextRate: SpeechRate): void {
    this.rate = nextRate
    if (this.activeAudio) {
      this.activeAudio.playbackRate = nextRate
    }
  }

  getStatus(): {
    isPlaying: boolean
    isPaused: boolean
    source: AudioPlaybackSource | null
    currentWordIndex: number
    currentParagraphIndex: number
  } {
    return {
      isPlaying: this.isPlaying,
      isPaused: this.isPaused,
      source: this.source,
      currentWordIndex: this.currentWordIndex,
      currentParagraphIndex: this.currentParagraphIndex,
    }
  }

  private clearFrame(): void {
    if (this.activeFrame !== null) {
      cancelAnimationFrame(this.activeFrame)
      this.activeFrame = null
    }
  }

  stop(ownerFilter?: TTSOwner): void {
    if (ownerFilter && this.owner && this.owner !== ownerFilter) return
    this.runId += 1
    this.clearFrame()
    if (this.activeController) {
      this.activeController.abort()
      this.activeController = null
    }
    if (this.activeAudio) {
      this.activeAudio.onended = null
      this.activeAudio.onerror = null
      this.activeAudio.pause()
      this.activeAudio.currentTime = 0
      this.activeAudio = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    this.owner = null
    this.source = null
    this.isPlaying = false
    this.isPaused = false
    this.currentWordIndex = -1
    this.currentParagraphIndex = -1
  }

  pause(): void {
    if (!this.isPlaying || this.isPaused) return
    if (this.activeAudio) {
      this.activeAudio.pause()
      this.isPaused = true
      this.emit({ type: 'pause', owner: this.owner ?? 'default', source: this.source ?? undefined })
      return
    }
    if (this.source === 'browser' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.pause()
      this.isPaused = true
      this.emit({ type: 'pause', owner: this.owner ?? 'default', source: 'browser' })
    }
  }

  resume(): void {
    if (!this.isPlaying || !this.isPaused) return
    if (this.activeAudio) {
      this.isPaused = false
      void this.activeAudio.play().catch(() => {
        this.stop()
      })
      this.emit({ type: 'resume', owner: this.owner ?? 'default', source: this.source ?? undefined })
      return
    }
    if (this.source === 'browser' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.resume()
      this.isPaused = false
      this.emit({ type: 'resume', owner: this.owner ?? 'default', source: 'browser' })
    }
  }

  /**
   * Continuous multi-paragraph playback with word-by-word highlight.
   * Priority order:
   * 1. Configured online voice (Microsoft Edge Neural TTS with word boundaries, or Google TTS),
   *    auto-trying the other online engine if the first fails
   * 2. Browser native `speechSynthesis` with `onboundary` where supported
   */
  async speakParagraphs(
    paragraphs: string[],
    options: {
      owner?: TTSOwner
      rate?: SpeechRate
      startParagraphOffset?: number
      overrideConfig?: TtsConfig
    } = {},
  ): Promise<void> {
    const cleaned = paragraphs.map((p) => p.trim()).filter(Boolean)
    if (!cleaned.length) return

    this.stop()
    const runId = this.runId
    const owner = options.owner ?? 'reader'
    const cfg = options.overrideConfig ?? currentConfig
    const startParagraphOffset = options.startParagraphOffset ?? 0
    if (options.rate) this.rate = options.rate

    this.owner = owner
    this.isPlaying = true
    this.isPaused = false
    this.currentWordIndex = -1
    this.currentParagraphIndex = startParagraphOffset

    const isCurrent = () => this.runId === runId

    // 1. Try Microsoft / Google online voices (configured engine first, then fallback)
    const onlineEngines = getOnlineEngineOrder(cfg)
    if (onlineEngines.length > 0) {
      const controller = new AbortController()
      this.activeController = controller
      let wordOffset = 0
      let started = false
      let anyOnlinePlayed = false

      for (let pIdx = 0; pIdx < cleaned.length; pIdx += 1) {
        if (!isCurrent()) return
        const text = cleaned[pIdx]
        const globalParagraphIdx = startParagraphOffset + pIdx
        let synth: SynthesizedParagraph | null = null

        for (const candidate of onlineEngines) {
          if (!isCurrent()) return
          try {
            synth = await fetchSynthesizedParagraph(
              text,
              candidate.engine,
              candidate.voice,
              controller.signal,
            )
            break
          } catch (err) {
            if (isAbortError(err) || !isCurrent()) return
            // Try next online engine
          }
        }

        if (!synth) {
          // If the very first paragraph couldn't be synthesized online at all, fall back to browser
          if (!anyOnlinePlayed) break
          continue
        }

        anyOnlinePlayed = true
        this.source = synth.source
        this.currentParagraphIndex = globalParagraphIdx
        this.emit({ type: 'source', owner, source: synth.source })
        this.emit({ type: 'paragraph', owner, source: synth.source, paragraphIndex: globalParagraphIdx })

        await new Promise<void>((resolve, reject) => {
          if (!isCurrent()) {
            reject(new DOMException('Cancelled', 'AbortError'))
            return
          }
          const audio = new Audio(synth!.url)
          audio.playbackRate = this.rate
          this.activeAudio = audio
          let lastWord = -1

          const trackWord = () => {
            if (!isCurrent() || this.activeAudio !== audio) return
            if (!this.isPaused && !audio.paused && synth!.words.length > 0) {
              const pos = audio.currentTime
              const match = synth!.words.find((w) => pos >= w.start && pos < w.end)
              if (match && lastWord !== wordOffset + match.index) {
                lastWord = wordOffset + match.index
                this.currentWordIndex = lastWord
                this.emit({
                  type: 'word',
                  owner,
                  source: synth!.source,
                  wordIndex: lastWord,
                  paragraphIndex: globalParagraphIdx,
                  localWordIndex: match.index,
                  word: match.word,
                })
              }
            }
            if (isCurrent() && this.activeAudio === audio) {
              this.activeFrame = requestAnimationFrame(trackWord)
            }
          }

          audio.onended = () => {
            this.clearFrame()
            if (this.activeAudio === audio) this.activeAudio = null
            resolve()
          }
          audio.onerror = () => {
            this.clearFrame()
            if (this.activeAudio === audio) this.activeAudio = null
            reject(new Error('Audio element playback error'))
          }

          audio
            .play()
            .then(() => {
              if (!isCurrent()) return
              if (!started) {
                started = true
                this.emit({ type: 'start', owner, source: synth!.source })
              }
              if (synth!.words.length > 0) {
                this.activeFrame = requestAnimationFrame(trackWord)
              }
            })
            .catch((err) => {
              this.clearFrame()
              if (this.activeAudio === audio) this.activeAudio = null
              reject(err instanceof Error ? err : new Error('Audio play failed'))
            })
        }).catch((err) => {
          if (isAbortError(err) || !isCurrent()) throw err
          // Continue cleanly to browser fallback if audio play fails
          anyOnlinePlayed = false
        })

        if (!anyOnlinePlayed && !isCurrent()) return
        if (!anyOnlinePlayed) break
        wordOffset += countWords(text)
      }

      if (anyOnlinePlayed && isCurrent()) {
        this.activeController = null
        this.isPlaying = false
        this.isPaused = false
        this.source = null
        this.currentWordIndex = -1
        this.emit({ type: 'end', owner })
        return
      }
    }

    if (!isCurrent()) return

    // 2. Final offline fallback: Browser Web Speech API
    await this.speakWithBrowserSequential(cleaned, owner, startParagraphOffset, runId)
  }

  private async speakWithBrowserSequential(
    paragraphs: string[],
    owner: TTSOwner,
    startParagraphOffset: number,
    runId: number,
  ): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.isPlaying = false
      this.isPaused = false
      this.source = null
      this.emit({ type: 'error', owner, error: '当前浏览器不支持语音朗读' })
      return
    }

    const isCurrent = () => this.runId === runId
    this.source = 'browser'
    this.emit({ type: 'source', owner, source: 'browser' })
    this.emit({ type: 'start', owner, source: 'browser' })

    let wordOffset = 0
    for (let pIdx = 0; pIdx < paragraphs.length; pIdx += 1) {
      if (!isCurrent()) return
      const text = paragraphs[pIdx]
      const globalParagraphIdx = startParagraphOffset + pIdx
      const boundaries = parseWordBoundaries(text)
      this.currentParagraphIndex = globalParagraphIdx
      this.emit({ type: 'paragraph', owner, source: 'browser', paragraphIndex: globalParagraphIdx })

      await new Promise<void>((resolve) => {
        if (!isCurrent()) {
          resolve()
          return
        }
        window.speechSynthesis.cancel()
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.lang = 'en-US'
        utterance.rate = this.rate
        const voice = pickEnglishBrowserVoice()
        if (voice) utterance.voice = voice

        utterance.onboundary = (event) => {
          if (!isCurrent() || event.name !== 'word') return
          const boundary = boundaries.find(
            (b) => event.charIndex >= b.start && event.charIndex < b.end,
          )
          if (boundary) {
            const globalIndex = wordOffset + boundary.index
            this.currentWordIndex = globalIndex
            this.emit({
              type: 'word',
              owner,
              source: 'browser',
              wordIndex: globalIndex,
              paragraphIndex: globalParagraphIdx,
              localWordIndex: boundary.index,
              word: boundary.word,
            })
          }
        }
        utterance.onend = () => resolve()
        utterance.onerror = () => resolve()
        window.speechSynthesis.speak(utterance)
      })

      wordOffset += boundaries.length
    }

    if (isCurrent()) {
      this.isPlaying = false
      this.isPaused = false
      this.source = null
      this.currentWordIndex = -1
      this.emit({ type: 'end', owner })
    }
  }
}

export const ttsService = new ContinuousTTSService()

/**
 * Convenience helper for single-word / short-phrase / preview pronunciation.
 * Stops any ongoing continuous reader session so two voices never overlap.
 */
export function stopSpeaking(): void {
  ttsService.stop()
}

export function speakEnglish(
  text: string,
  rate = 1.0,
  onEnd?: () => void,
  overrideConfig?: TtsConfig,
): void {
  const cleanText = text.trim()
  if (!cleanText) {
    onEnd?.()
    return
  }

  const normalizedRate: SpeechRate =
    rate <= 0.85 ? 0.8 : rate >= 1.1 ? 1.2 : 1.0

  const unsubscribe = ttsService.subscribe((event) => {
    if (event.owner !== 'wordcard') return
    if (event.type === 'end' || event.type === 'error') {
      unsubscribe()
      onEnd?.()
    }
  })

  void ttsService
    .speakParagraphs([cleanText], {
      owner: 'wordcard',
      rate: normalizedRate,
      overrideConfig,
    })
    .catch(() => {
      unsubscribe()
      onEnd?.()
    })
}
