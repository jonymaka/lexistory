import type { TtsConfig } from '../types'

export const DEFAULT_TTS_CONFIG: TtsConfig = {
  engine: 'microsoft',
  voice: 'en-US-AriaNeural',
}

let currentConfig: TtsConfig = { ...DEFAULT_TTS_CONFIG }
let activeAudio: HTMLAudioElement | null = null
let activeRequestController: AbortController | null = null
let currentRunId = 0
const audioUrlCache = new Map<string, string>()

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

function speakWithBrowser(text: string, rate: number, onEnd?: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.()
    return
  }
  window.speechSynthesis.cancel()

  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-US'
  utterance.rate = rate
  const voice = pickEnglishBrowserVoice()
  if (voice) utterance.voice = voice

  utterance.onend = () => onEnd?.()
  utterance.onerror = () => onEnd?.()
  window.speechSynthesis.speak(utterance)
}

export function stopSpeaking(): void {
  currentRunId += 1
  if (activeRequestController) {
    activeRequestController.abort()
    activeRequestController = null
  }
  if (activeAudio) {
    activeAudio.pause()
    activeAudio.currentTime = 0
    activeAudio = null
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel()
  }
}

export function speakEnglish(
  text: string,
  rate = 0.95,
  onEnd?: () => void,
  overrideConfig?: TtsConfig,
): void {
  const cleanText = text.trim()
  if (!cleanText) {
    onEnd?.()
    return
  }

  stopSpeaking()
  const runId = currentRunId
  const cfg = overrideConfig ?? currentConfig

  if (cfg.engine === 'browser') {
    speakWithBrowser(cleanText, rate, onEnd)
    return
  }

  const cacheKey = `${cfg.engine}|${cfg.voice}|${rate}|${cleanText}`
  const cachedUrl = audioUrlCache.get(cacheKey)

  const playUrl = (url: string) => {
    if (runId !== currentRunId) return
    const audio = new Audio(url)
    activeAudio = audio
    // Google slow flag is handled server-side; adjust playbackRate smoothly for other rates.
    if (cfg.engine === 'google' && rate !== 0.75) {
      audio.playbackRate = rate
    }
    audio.onended = () => {
      if (runId === currentRunId) {
        activeAudio = null
        onEnd?.()
      }
    }
    audio.onerror = () => {
      if (runId === currentRunId) {
        activeAudio = null
        speakWithBrowser(cleanText, rate, onEnd)
      }
    }
    audio.play().catch(() => {
      if (runId === currentRunId) {
        activeAudio = null
        speakWithBrowser(cleanText, rate, onEnd)
      }
    })
  }

  if (cachedUrl) {
    playUrl(cachedUrl)
    return
  }

  const controller = new AbortController()
  activeRequestController = controller

  fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: controller.signal,
    body: JSON.stringify({
      engine: cfg.engine,
      voice: cfg.voice,
      text: cleanText,
      rate,
    }),
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`TTS HTTP ${res.status}`)
      const blob = await res.blob()
      if (!blob.size) throw new Error('Empty audio blob')
      const url = URL.createObjectURL(blob)
      audioUrlCache.set(cacheKey, url)
      // Keep cache bounded to 40 clips
      if (audioUrlCache.size > 40) {
        const oldestKey = audioUrlCache.keys().next().value
        if (oldestKey) {
          const oldUrl = audioUrlCache.get(oldestKey)
          if (oldUrl) URL.revokeObjectURL(oldUrl)
          audioUrlCache.delete(oldestKey)
        }
      }
      playUrl(url)
    })
    .catch((err) => {
      if (err instanceof DOMException && err.name === 'AbortError') return
      if (runId === currentRunId) {
        activeRequestController = null
        // Graceful fallback to browser speech synthesis if online TTS is unreachable
        speakWithBrowser(cleanText, rate, onEnd)
      }
    })
}
