import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownRight,
  BookOpenText,
  Highlighter,
  History,
  Languages,
  Loader2,
  Pause,
  PenLine,
  Pin,
  PinOff,
  Play,
  Plus,
  Printer,
  RefreshCw,
  Settings,
  Square,
  Star,
  Volume2,
  Wand2,
  X,
} from 'lucide-react'
import type {
  AudioPlaybackSource,
  GeneratedLesson,
  GenreId,
  GradeStageId,
  LengthId,
  LlmConfig,
  SpeechRate,
  StarredWord,
  TtsConfig,
  WordEntry,
} from './types'
import { GENRES, GRADE_STAGES, LENGTHS } from './data/presets'
import {
  checkWordCoverage,
  parseWordInput,
  tokenizeParagraphForReading,
} from './utils/words'
import { DEFAULT_LLM_CONFIG, generateLessonWithLlm } from './utils/llm'
import {
  DEFAULT_TTS_CONFIG,
  SPEECH_RATES,
  isSpeechSupported,
  setTtsConfig as applyTtsConfig,
  speakEnglish,
  stopSpeaking,
  ttsService,
} from './utils/tts'
import { SettingsModal } from './components/SettingsModal'
import { WordCardPanel } from './components/WordCardPanel'
import { ClozeView } from './components/ClozeView'
import { HistoryDrawer } from './components/HistoryDrawer'

const STORAGE_KEYS = {
  config: 'lexistory_llm_config_v1',
  tts: 'lexistory_tts_config_v1',
  history: 'lexistory_history_v1',
  starred: 'lexistory_starred_v1',
  composerPinned: 'lexistory_composer_pinned_v1',
}

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function App() {
  const [llmConfig, setLlmConfig] = useState<LlmConfig>(() => ({
    ...DEFAULT_LLM_CONFIG,
    ...loadStorage<Partial<LlmConfig>>(STORAGE_KEYS.config, {}),
  }))
  const [ttsConfig, setTtsConfig] = useState<TtsConfig>(() => ({
    ...DEFAULT_TTS_CONFIG,
    ...loadStorage<Partial<TtsConfig>>(STORAGE_KEYS.tts, {}),
  }))
  const [history, setHistory] = useState<GeneratedLesson[]>(() =>
    loadStorage<GeneratedLesson[]>(STORAGE_KEYS.history, []),
  )
  const [starredWords, setStarredWords] = useState<StarredWord[]>(() =>
    loadStorage<StarredWord[]>(STORAGE_KEYS.starred, []),
  )

  const [wordText, setWordText] = useState('')
  const [gradeStage, setGradeStage] = useState<GradeStageId>('primary-high')
  const [genre, setGenre] = useState<GenreId>('story')
  const [length, setLength] = useState<LengthId>('medium')
  const [topicHint, setTopicHint] = useState('')

  const [lesson, setLesson] = useState<GeneratedLesson | null>(null)
  const [viewMode, setViewMode] = useState<'read' | 'cloze'>('read')
  const [composerHovered, setComposerHovered] = useState(false)
  const [composerPinned, setComposerPinned] = useState<boolean>(() =>
    loadStorage<boolean>(STORAGE_KEYS.composerPinned, false),
  )
  const [composerMobileOpen, setComposerMobileOpen] = useState(false)
  const hoverCloseTimerRef = useRef<number | null>(null)
  const [showTranslation, setShowTranslation] = useState(false)
  const [showHighlights, setShowHighlights] = useState(true)
  const [selectedEntry, setSelectedEntry] = useState<WordEntry | null>(null)

  const [generating, setGenerating] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)

  const [speaking, setSpeaking] = useState(false)
  const [paused, setPaused] = useState(false)
  const [speakingParaIdx, setSpeakingParaIdx] = useState<number | null>(null)
  const [activeReadingWord, setActiveReadingWord] = useState<{
    paragraphIndex: number
    localWordIndex: number
  } | null>(null)
  const [speechSource, setSpeechSource] = useState<AudioPlaybackSource | null>(null)
  const [speechRate, setSpeechRate] = useState<SpeechRate>(1.0)

  useEffect(() => {
    const unsubscribe = ttsService.subscribe((event) => {
      if (event.owner !== 'reader') return
      switch (event.type) {
        case 'source':
          setSpeechSource(event.source ?? null)
          break
        case 'start':
          setSpeaking(true)
          setPaused(false)
          break
        case 'pause':
          setPaused(true)
          break
        case 'resume':
          setPaused(false)
          break
        case 'paragraph':
          if (event.paragraphIndex !== undefined) {
            setSpeakingParaIdx(event.paragraphIndex)
          }
          break
        case 'word':
          if (event.paragraphIndex !== undefined && event.localWordIndex !== undefined) {
            setSpeakingParaIdx(event.paragraphIndex)
            setActiveReadingWord({
              paragraphIndex: event.paragraphIndex,
              localWordIndex: event.localWordIndex,
            })
          }
          break
        case 'end':
        case 'error':
          setSpeaking(false)
          setPaused(false)
          setSpeakingParaIdx(null)
          setActiveReadingWord(null)
          setSpeechSource(null)
          break
      }
    })
    return () => {
      unsubscribe()
      ttsService.stop('reader')
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.config, JSON.stringify(llmConfig))
  }, [llmConfig])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.tts, JSON.stringify(ttsConfig))
    applyTtsConfig(ttsConfig)
  }, [ttsConfig])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history.slice(0, 30)))
  }, [history])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.starred, JSON.stringify(starredWords))
  }, [starredWords])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.composerPinned, JSON.stringify(composerPinned))
  }, [composerPinned])

  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current !== null) {
        window.clearTimeout(hoverCloseTimerRef.current)
      }
    }
  }, [])

  const openHoverComposer = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current)
      hoverCloseTimerRef.current = null
    }
    setComposerHovered(true)
  }

  const scheduleCloseHoverComposer = () => {
    if (composerPinned) return
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current)
    }
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setComposerHovered(false)
      hoverCloseTimerRef.current = null
    }, 220)
  }

  const showDesktopComposer = Boolean(lesson && (composerPinned || composerHovered))
  const showWordCard = Boolean(lesson && viewMode === 'read' && selectedEntry)

  const handleOpenWordCard = (entry: WordEntry) => {
    setSelectedEntry(entry)
    // Auto-hide unpinned left hover panel when inspecting a word card.
    // On narrower laptops, also unpin so the center reading column stays spacious.
    if (!composerPinned) {
      setComposerHovered(false)
    } else if (typeof window !== 'undefined' && window.innerWidth < 1360) {
      setComposerPinned(false)
      setComposerHovered(false)
    }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false)
        } else if (historyOpen) {
          setHistoryOpen(false)
        } else if (composerMobileOpen) {
          setComposerMobileOpen(false)
        } else if (composerHovered && !composerPinned) {
          setComposerHovered(false)
        } else if (selectedEntry) {
          setSelectedEntry(null)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedEntry, settingsOpen, historyOpen, composerMobileOpen, composerHovered, composerPinned])

  const parsedWords = useMemo(() => parseWordInput(wordText), [wordText])

  const isApiReady = Boolean(llmConfig.baseUrl.trim() && llmConfig.model.trim())

  const coverage = useMemo(
    () =>
      lesson
        ? checkWordCoverage(lesson.targetWords, lesson.paragraphs, lesson.wordEntries)
        : { covered: [], missing: [] },
    [lesson],
  )

  const starredSet = useMemo(
    () => new Set(starredWords.map((w) => w.word.toLowerCase())),
    [starredWords],
  )

  const handleSaveConfig = (next: LlmConfig, nextTts: TtsConfig) => {
    setLlmConfig(next)
    setTtsConfig(nextTts)
    applyTtsConfig(nextTts)
    setErrorMsg(null)
  }

  const runGenerate = async (overrides?: {
    words?: string[]
    gradeStage?: GradeStageId
    genre?: GenreId
    length?: LengthId
    topicHint?: string
  }) => {
    setErrorMsg(null)
    const targetWords = overrides?.words ?? parsedWords
    const targetStage = overrides?.gradeStage ?? gradeStage
    const targetGenre = overrides?.genre ?? genre
    const targetLength = overrides?.length ?? length
    const targetTopic = overrides?.topicHint ?? topicHint

    if (targetWords.length === 0) {
      setErrorMsg('请先输入至少 1 个英文单词。')
      return
    }
    if (!isApiReady) {
      setSettingsOpen(true)
      setErrorMsg('请先配置通用大模型 API（Base URL / API Key / 模型名），再点击生成。')
      return
    }

    stopSpeaking()
    setSpeaking(false)
    setPaused(false)
    setSpeakingParaIdx(null)
    setActiveReadingWord(null)
    setSpeechSource(null)
    setSelectedEntry(null)
    setComposerMobileOpen(false)
    if (!composerPinned) {
      setComposerHovered(false)
    }
    setGenerating(true)

    try {
      const nextLesson = await generateLessonWithLlm({
        config: llmConfig,
        words: targetWords,
        gradeStage: targetStage,
        genre: targetGenre,
        length: targetLength,
        topicHint: targetTopic,
      })
      setLesson(nextLesson)
      setViewMode('read')
      setShowTranslation(false)
      setHistory((prev) => [nextLesson, ...prev.filter((i) => i.id !== nextLesson.id)])
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '生成失败，请检查 API 配置后重试。')
    } finally {
      setGenerating(false)
    }
  }

  const handleEasierRewrite = () => {
    if (!lesson) return
    const idx = GRADE_STAGES.findIndex((s) => s.id === lesson.gradeStage)
    const easierStage = idx > 0 ? GRADE_STAGES[idx - 1].id : 'primary-low'
    setGradeStage(easierStage)
    void runGenerate({
      words: lesson.targetWords,
      gradeStage: easierStage,
      genre: lesson.genre,
      length: 'short',
      topicHint: lesson.topicHint,
    })
  }

  const handleRemoveParsedWord = (wordToRemove: string) => {
    const next = parsedWords.filter(
      (w) => w.toLowerCase() !== wordToRemove.toLowerCase(),
    )
    setWordText(next.join(', '))
  }

  const handleToggleStar = (entry: WordEntry) => {
    const key = entry.word.toLowerCase()
    setStarredWords((prev) => {
      if (prev.some((w) => w.word.toLowerCase() === key)) {
        return prev.filter((w) => w.word.toLowerCase() !== key)
      }
      return [
        {
          word: entry.word,
          phonetic: entry.phonetic,
          meaningZh: entry.meaningZh,
          pos: entry.pos,
          addedAt: Date.now(),
        },
        ...prev,
      ]
    })
  }

  const handleToggleReadAloud = () => {
    if (!lesson || !isSpeechSupported()) return
    if (speaking) {
      if (paused) ttsService.resume()
      else ttsService.pause()
      return
    }
    const paragraphs = lesson.paragraphs.map((p) => p.en)
    setSpeaking(true)
    setPaused(false)
    setSpeakingParaIdx(0)
    setActiveReadingWord(null)
    void ttsService.speakParagraphs(paragraphs, {
      owner: 'reader',
      rate: speechRate,
      startParagraphOffset: 0,
      overrideConfig: ttsConfig,
    })
  }

  const handleStopReadAloud = () => {
    ttsService.stop('reader')
    setSpeaking(false)
    setPaused(false)
    setSpeakingParaIdx(null)
    setActiveReadingWord(null)
    setSpeechSource(null)
  }

  const handleSpeakParagraph = (idx: number) => {
    if (!lesson || !isSpeechSupported()) return
    if (speaking && speakingParaIdx === idx) {
      if (paused) ttsService.resume()
      else ttsService.pause()
      return
    }
    const remaining = lesson.paragraphs.slice(idx).map((p) => p.en)
    setSpeaking(true)
    setPaused(false)
    setSpeakingParaIdx(idx)
    setActiveReadingWord(null)
    void ttsService.speakParagraphs(remaining, {
      owner: 'reader',
      rate: speechRate,
      startParagraphOffset: idx,
      overrideConfig: ttsConfig,
    })
  }

  const cycleSpeechRate = () => {
    const currentIdx = SPEECH_RATES.indexOf(speechRate)
    const nextRate = SPEECH_RATES[(currentIdx + 1) % SPEECH_RATES.length]
    setSpeechRate(nextRate)
    ttsService.setRate(nextRate)
  }

  const sourceLabel =
    speechSource === 'microsoft'
      ? '微软'
      : speechSource === 'google'
        ? 'Google'
        : speechSource === 'browser'
          ? '本地'
          : null

  const handleImportData = (data: {
    history?: GeneratedLesson[]
    starredWords?: StarredWord[]
  }) => {
    if (data.history) {
      setHistory((prev) => {
        const seen = new Set(prev.map((i) => i.id))
        const merged = [...prev]
        for (const item of data.history ?? []) {
          if (item?.id && !seen.has(item.id)) {
            merged.push(item)
            seen.add(item.id)
          }
        }
        return merged.sort((a, b) => b.createdAt - a.createdAt).slice(0, 60)
      })
    }
    if (data.starredWords) {
      setStarredWords((prev) => {
        const seen = new Set(prev.map((w) => w.word.toLowerCase()))
        const merged = [...prev]
        for (const w of data.starredWords ?? []) {
          const key = w?.word?.toLowerCase()
          if (key && !seen.has(key)) {
            merged.push(w)
            seen.add(key)
          }
        }
        return merged
      })
    }
  }

  const canMakeEasier = lesson ? lesson.gradeStage !== 'primary-low' : false

  const renderComposerForm = (compact = false) => (
    <div className={compact ? 'space-y-3' : 'space-y-5'}>
      {/* Words */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[15px] font-bold text-[var(--ink)]">
            输入要学的英文单词
          </label>
          <div className="flex items-center gap-2">
            {parsedWords.length > 0 && (
              <button
                type="button"
                onClick={() => setWordText('')}
                className="text-[13px] text-[var(--ink-muted)] hover:text-[var(--danger)] transition-colors cursor-pointer"
              >
                清空
              </button>
            )}
            <span
              className={`rounded-full px-2.5 py-0.5 text-[13px] font-mono font-semibold ${
                parsedWords.length > 12
                  ? 'bg-[var(--amber-soft)] text-[#923f0d]'
                  : 'bg-[var(--forest-soft)] text-[var(--forest)]'
              }`}
            >
              {parsedWords.length} 词
            </span>
          </div>
        </div>

        <textarea
          rows={compact ? 3 : 6}
          value={wordText}
          onChange={(e) => setWordText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault()
              void runGenerate()
            }
          }}
          placeholder="例如：morning, curious, look forward to, umbrella&#10;支持逗号、分号、换行分隔（保留短语内空格）"
          className={`w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg-paper)] px-3.5 font-mono leading-relaxed text-[var(--ink)] outline-none focus:border-[var(--forest)] focus:bg-white focus:ring-4 focus:ring-[var(--forest)]/10 resize-y ${
            compact ? 'text-[16px] py-2' : 'text-base rounded-2xl px-4 py-3'
          }`}
        />

        {parsedWords.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {parsedWords.map((w) => (
              <span
                key={w.toLowerCase()}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--amber-soft)] border border-[var(--amber-border)] px-2.5 py-0.5 text-[13px] font-mono font-medium text-[#923f0d]"
              >
                {w}
                <button
                  type="button"
                  onClick={() => handleRemoveParsedWord(w)}
                  className="text-[#923f0d]/60 hover:text-[var(--danger)] cursor-pointer"
                  aria-label={`移除 ${w}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        {parsedWords.length > 12 && (
          <div className="mt-1.5 flex items-start gap-1.5 rounded-xl bg-[var(--amber-soft)] px-3 py-1.5 text-[13px] text-[#923f0d]">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>单词超过 12 个，建议每篇控制在 6–10 个词，故事更自然好读。</span>
          </div>
        )}
      </div>

      {/* Grade Stage */}
      <div>
        <label className="block text-[15px] font-bold text-[var(--ink)] mb-1.5">
          选择学段
        </label>
        <div className={`grid gap-1.5 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
          {GRADE_STAGES.map((stage) => {
            const active = gradeStage === stage.id
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => setGradeStage(stage.id)}
                className={`rounded-xl border text-left transition-all cursor-pointer ${
                  compact ? 'px-2.5 py-1.5 flex items-baseline justify-between gap-1' : 'px-3 py-2.5'
                } ${
                  active
                    ? 'border-[var(--forest)] bg-[var(--forest)] text-white shadow-sm'
                    : 'border-[var(--line)] bg-white text-[var(--ink-soft)] hover:border-[var(--line-strong)]'
                }`}
              >
                <div className="text-[15px] font-bold whitespace-nowrap">{stage.label}</div>
                <div className={`text-xs whitespace-nowrap ${compact ? '' : 'mt-0.5'} ${active ? 'text-white/85' : 'text-[var(--ink-muted)]'}`}>
                  {stage.cefr}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Genre & Length */}
      <div className={compact ? 'space-y-3' : 'grid grid-cols-1 sm:grid-cols-2 gap-4'}>
        <div>
          <label className="block text-[15px] font-bold text-[var(--ink)] mb-1.5">
            体裁
          </label>
          <div className="flex flex-wrap gap-1.5">
            {GENRES.map((g) => {
              const active = genre === g.id
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGenre(g.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[14.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--forest)] bg-[var(--forest-soft)] text-[var(--forest)] font-semibold'
                      : 'border-[var(--line)] bg-white text-[var(--ink-soft)] hover:border-[var(--line-strong)]'
                  }`}
                >
                  {g.label}
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <label className="block text-[15px] font-bold text-[var(--ink)] mb-1.5">
            篇幅
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {LENGTHS.map((l) => {
              const active = length === l.id
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setLength(l.id)}
                  className={`rounded-lg border py-1.5 px-1 text-center transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--forest)] bg-[var(--forest-soft)] text-[var(--forest)]'
                      : 'border-[var(--line)] bg-white text-[var(--ink-soft)] hover:border-[var(--line-strong)]'
                  }`}
                >
                  <div className="text-[14.5px] font-semibold whitespace-nowrap">{l.label}</div>
                  <div className="text-xs opacity-80 whitespace-nowrap">{l.range}</div>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Optional Topic */}
      <div>
        <label className="block text-[15px] font-semibold text-[var(--ink-soft)] mb-1">
          场景提示（可选）
        </label>
        <input
          type="text"
          value={topicHint}
          onChange={(e) => setTopicHint(e.target.value)}
          placeholder="如：露营、校园运动会、厨房做饭..."
          className={`w-full rounded-xl border border-[var(--line)] bg-white px-3.5 text-[16px] text-[var(--ink)] outline-none focus:border-[var(--forest)] focus:ring-2 focus:ring-[var(--forest)]/15 ${
            compact ? 'h-10' : 'h-11'
          }`}
        />
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3.5 py-2 text-[14px] text-[var(--danger)]">
          {errorMsg}
        </div>
      )}

      <button
        type="button"
        onClick={() => void runGenerate()}
        disabled={generating}
        className={`${compact ? 'h-11 text-[16px] rounded-xl' : 'h-12 text-base rounded-2xl'} w-full inline-flex items-center justify-center gap-2 bg-[var(--forest)] px-5 font-bold text-white shadow-sm hover:bg-[var(--forest-hover)] disabled:opacity-60 transition-all cursor-pointer`}
      >
        {generating ? (
          <>
            <Loader2 className="h-4.5 w-4.5 animate-spin" />
            正在生成课文…
          </>
        ) : (
          <>
            <Wand2 className="h-4.5 w-4.5" />
            生成英文短文
          </>
        )}
      </button>
    </div>
  )

  return (
    <div className="min-h-screen flex flex-col">
      {/* Minimal, distraction-free Header */}
      <header className="sticky top-0 z-30 h-14 border-b border-[var(--line)] bg-[var(--bg-paper)]/95 backdrop-blur-md no-print">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--forest)] text-white">
              <BookOpenText className="h-4.5 w-4.5" />
            </div>
            <span className="text-[15px] font-bold tracking-tight text-[var(--ink)]">
              词境成文
            </span>
          </div>

          {/* Center Reading Controls (only when lesson is open) */}
          {lesson && !generating && (
            <div className="flex items-center gap-2">
              <div className="inline-flex h-9 items-center rounded-xl bg-[var(--bg-paper-soft)] p-1 border border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => setViewMode('read')}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-all cursor-pointer ${
                    viewMode === 'read'
                      ? 'bg-white text-[var(--forest)] shadow-xs'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  精读
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('cloze')
                    setSelectedEntry(null)
                  }}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-all cursor-pointer ${
                    viewMode === 'cloze'
                      ? 'bg-white text-[#923f0d] shadow-xs'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <PenLine className="h-3 w-3" />
                  挖空
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (window.innerWidth >= 1024) {
                    setComposerPinned((p) => {
                      const next = !p
                      if (next) setComposerHovered(true)
                      else setComposerHovered(false)
                      return next
                    })
                  } else {
                    setComposerMobileOpen(true)
                  }
                }}
                className={`inline-flex h-9 items-center gap-1 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  composerPinned
                    ? 'border-[var(--forest)]/40 bg-[var(--forest-soft)] text-[var(--forest)]'
                    : 'border-[var(--line)] bg-white text-[var(--ink-soft)] hover:border-[var(--forest)]/40 hover:text-[var(--forest)]'
                }`}
                title="鼠标移至屏幕左侧可自动展开换词面板，点击可固定/取消固定"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">换词</span>
              </button>
            </div>
          )}

          {/* Right Utilities */}
          <div className="flex items-center gap-1.5 shrink-0">
            {lesson && !generating && (
              <>
                {viewMode === 'read' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowHighlights((v) => !v)}
                      className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                        showHighlights
                          ? 'border-[var(--amber-border)] bg-[var(--amber-soft)] text-[#923f0d]'
                          : 'border-transparent text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)]'
                      }`}
                      title={showHighlights ? '隐藏高亮词底纹与下划线' : '显示高亮词底纹与下划线'}
                    >
                      <Highlighter className="h-4 w-4" />
                      <span className="hidden md:inline">高亮</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowTranslation((v) => !v)}
                      className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                        showTranslation
                          ? 'border-[var(--forest)]/30 bg-[var(--forest-soft)] text-[var(--forest)]'
                          : 'border-transparent text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)]'
                      }`}
                      title="显示/隐藏译文"
                    >
                      <Languages className="h-4 w-4" />
                      <span className="hidden md:inline">译文</span>
                    </button>
                  </>
                )}

                {isSpeechSupported() && (
                  <div className="inline-flex h-9 items-center rounded-xl border border-[var(--line)] bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={handleToggleReadAloud}
                      className={`inline-flex h-full items-center gap-1.5 px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                        speaking && !paused
                          ? 'bg-[var(--forest-soft)] text-[var(--forest)]'
                          : 'text-[var(--ink)] hover:bg-[var(--bg-paper-soft)]'
                      }`}
                      title={speaking ? (paused ? '继续朗读' : '暂停朗读') : '连续朗读全文'}
                    >
                      {speaking && !paused ? (
                        <>
                          <Pause className="h-3.5 w-3.5 text-[var(--forest)]" />
                          <span className="hidden sm:inline">暂停</span>
                        </>
                      ) : speaking && paused ? (
                        <>
                          <Play className="h-3.5 w-3.5 fill-[var(--forest)] text-[var(--forest)]" />
                          <span className="hidden sm:inline">继续</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-4 w-4 text-[var(--forest)]" />
                          <span className="hidden sm:inline">朗读</span>
                        </>
                      )}
                    </button>
                    {speaking && (
                      <button
                        type="button"
                        onClick={handleStopReadAloud}
                        className="inline-flex h-full items-center border-l border-[var(--line)] px-2 text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors cursor-pointer"
                        title="停止朗读"
                        aria-label="停止朗读"
                      >
                        <Square className="h-3 w-3 fill-current" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={cycleSpeechRate}
                      className="h-full border-l border-[var(--line)] px-2 text-[11px] font-mono text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      title="切换语速（0.8× / 1.0× / 1.2×）"
                    >
                      {speechRate.toFixed(1)}×
                    </button>
                    {sourceLabel && (
                      <span
                        className="hidden md:inline-flex h-full items-center border-l border-[var(--line)] bg-[var(--bg-paper-soft)] px-2 text-[10px] font-semibold text-[var(--ink-muted)]"
                        title={`当前朗读来源：${sourceLabel}`}
                      >
                        {sourceLabel}
                      </span>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] transition-colors cursor-pointer"
                  title="打印学习单"
                >
                  <Printer className="h-4 w-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] transition-colors cursor-pointer"
              title="历史记录与生词本"
            >
              <History className="h-4 w-4" />
              {starredWords.length > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--amber)]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                isApiReady
                  ? 'text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)]'
                  : 'bg-[var(--amber-soft)] text-[#923f0d] border border-[var(--amber-border)]'
              }`}
              title="模型与语音配置"
            >
              <Settings className="h-4 w-4" />
              {!isApiReady && <span className="hidden sm:inline font-semibold">配置 API</span>}
            </button>
          </div>
        </div>
      </header>

      {/* Left-edge hover trigger strip (desktop only, when lesson is open & panel not visible) */}
      {lesson && !generating && !showDesktopComposer && (
        <div
          onMouseEnter={openHoverComposer}
          className="hidden lg:flex fixed left-0 top-14 bottom-0 w-7 z-20 items-center justify-start group cursor-pointer no-print"
          aria-label="移至此处展开换词面板"
        >
          <div className="h-20 w-1.5 ml-1 rounded-full bg-[var(--line-strong)]/70 group-hover:bg-[var(--forest)] group-hover:w-2 transition-all" />
        </div>
      )}

      {/* Main Stage */}
      <main
        className={`mx-auto w-full flex-1 px-4 sm:px-6 py-8 sm:py-12 transition-all ${
          showDesktopComposer && showWordCard
            ? 'max-w-[1620px]'
            : showDesktopComposer || showWordCard
              ? 'max-w-[1380px]'
              : 'max-w-6xl'
        }`}
      >
        {generating ? (
          /* Clean Generating State */
          <div className="max-w-[66ch] mx-auto py-16 space-y-6 animate-pulse">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--forest)]">
              <Loader2 className="h-5 w-5 animate-spin" />
              正在为你创作专属英文短文…
            </div>
            <div className="h-11 w-2/3 rounded-xl bg-[var(--line)]/70" />
            <div className="space-y-3.5 pt-6">
              <div className="h-5 w-full rounded bg-[var(--line)]/60" />
              <div className="h-5 w-11/12 rounded bg-[var(--line)]/60" />
              <div className="h-5 w-4/5 rounded bg-[var(--line)]/60" />
            </div>
            <div className="space-y-3.5 pt-4">
              <div className="h-5 w-full rounded bg-[var(--line)]/50" />
              <div className="h-5 w-10/12 rounded bg-[var(--line)]/50" />
              <div className="h-5 w-3/4 rounded bg-[var(--line)]/50" />
            </div>
          </div>
        ) : !lesson ? (
          /* Screen 1: Bold Centered Composer (Zero Split-Screen Clutter) */
          <div className="max-w-2xl mx-auto space-y-7 animate-fade-in-up">
            <div className="text-center space-y-2.5">
              <h1 className="font-editorial text-4xl sm:text-5xl font-semibold tracking-tight text-[var(--ink)]">
                词境成文
              </h1>
              <p className="text-sm sm:text-base text-[var(--ink-soft)]">
                输入正在学的英文单词，生成一篇清爽、好读、适合当前学段的短文
              </p>
            </div>

            <div className="paper-sheet rounded-3xl p-6 sm:p-8">
              {renderComposerForm()}
            </div>

            {history.length > 0 && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--forest)] transition-colors cursor-pointer"
                >
                  <History className="h-3.5 w-3.5" />
                  打开之前的历史短文（{history.length} 篇）
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Screen 2: Pure, Distraction-Free Full-Focus Reader (with non-overlapping left panel) */
          <div className="flex flex-col lg:flex-row gap-5 xl:gap-7 items-start">
            {/* Desktop non-overlapping left composer panel (hover-reveal or pinned) */}
            {showDesktopComposer && (
              <aside
                onMouseEnter={openHoverComposer}
                onMouseLeave={scheduleCloseHoverComposer}
                className="hidden lg:block w-[348px] xl:w-[368px] shrink-0 paper-sheet rounded-2xl px-4 py-4 lg:sticky lg:top-[68px] max-h-[calc(100vh-80px)] overflow-y-auto no-print animate-slide-in-left"
              >
                <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[var(--line)]">
                  <span className="text-[16px] font-bold tracking-wide text-[var(--ink)]">
                    换词 / 重新生成
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setComposerPinned((p) => {
                          const next = !p
                          if (next) setComposerHovered(true)
                          return next
                        })
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                        composerPinned
                          ? 'bg-[var(--forest-soft)] text-[var(--forest)]'
                          : 'text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)]'
                      }`}
                      title={composerPinned ? '取消固定（移开鼠标自动收起）' : '固定在左侧不自动收起'}
                    >
                      {composerPinned ? (
                        <>
                          <Pin className="h-3 w-3" />
                          已固定
                        </>
                      ) : (
                        <>
                          <PinOff className="h-3 w-3" />
                          固定
                        </>
                      )}
                    </button>
                    {!composerPinned && (
                      <button
                        type="button"
                        onClick={() => setComposerHovered(false)}
                        className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] cursor-pointer"
                        aria-label="收起换词面板"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {renderComposerForm(true)}
              </aside>
            )}

            <article
              className="flex-1 w-full min-w-0 max-w-[740px] mx-auto print-article"
            >
              {/* Print-only student header */}
              <div className="print-only mb-6 border-b border-neutral-300 pb-3 text-xs text-neutral-700">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-black">
                    词境成文 · 英语情景阅读学习单
                  </span>
                  <span>姓名：__________　班级：________　日期：__________</span>
                </div>
              </div>

              {/* Bold, prominent title */}
              <header className="mb-9 sm:mb-11">
                <h1 className="font-editorial text-4xl sm:text-[46px] font-semibold tracking-tight text-[var(--ink)] leading-[1.15]">
                  {lesson.title}
                </h1>
                {lesson.titleZh && (showTranslation || viewMode === 'cloze') && (
                  <p className="mt-2.5 text-base sm:text-lg text-[var(--ink-muted)]">
                    {lesson.titleZh}
                  </p>
                )}
              </header>

              {/* Reading / Cloze Content — Zero visual noise */}
              {viewMode === 'read' ? (
                <div className="space-y-8">
                  {lesson.paragraphs.map((p, idx) => {
                    const tokens = tokenizeParagraphForReading(p.en, lesson.wordEntries)
                    const isThisParaSpeaking =
                      speaking && speakingParaIdx === idx
                    return (
                      <div
                        key={idx}
                        className={`group relative rounded-2xl transition-colors ${
                          isThisParaSpeaking
                            ? 'bg-[var(--forest-soft)]/55 -mx-4 px-4 py-3'
                            : ''
                        }`}
                      >
                        {isSpeechSupported() && (
                          <button
                            type="button"
                            onClick={() => handleSpeakParagraph(idx)}
                            className={`no-print hidden sm:inline-flex absolute -left-10 top-2 h-7 w-7 items-center justify-center rounded-full transition-all cursor-pointer ${
                              isThisParaSpeaking
                                ? 'opacity-100 bg-[var(--forest)] text-white shadow-sm'
                                : 'opacity-0 group-hover:opacity-100 bg-[var(--bg-paper-soft)] text-[var(--ink-muted)] hover:text-[var(--forest)] hover:bg-[var(--forest-soft)]'
                            }`}
                            title={
                              isThisParaSpeaking
                                ? paused
                                  ? '继续朗读'
                                  : '暂停朗读'
                                : '从本段开始连续朗读'
                            }
                          >
                            {isThisParaSpeaking ? (
                              paused ? (
                                <Play className="h-3 w-3 fill-current" />
                              ) : (
                                <Pause className="h-3 w-3" />
                              )
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}

                        <p className="font-editorial text-[22px] sm:text-[25px] leading-[2.0] text-[var(--ink)] m-0">
                          {tokens.map((tok, sIdx) => {
                            if (tok.type === 'space') {
                              return <span key={sIdx}>{tok.value}</span>
                            }
                            if (tok.type === 'phrase' && tok.entry && tok.tokens) {
                              const isActive =
                                selectedEntry?.word.toLowerCase() ===
                                tok.entry.word.toLowerCase()
                              const isPhraseReading = tok.tokens.some(
                                (sub) =>
                                  sub.type === 'word' &&
                                  activeReadingWord?.paragraphIndex === idx &&
                                  activeReadingWord?.localWordIndex === sub.wordIndex,
                              )
                              return (
                                <button
                                  key={sIdx}
                                  type="button"
                                  data-active={isActive}
                                  data-highlighted={showHighlights}
                                  data-reading={isPhraseReading}
                                  onClick={() => handleOpenWordCard(tok.entry!)}
                                  className="target-word-chip font-editorial inline align-baseline font-medium"
                                >
                                  {tok.tokens.map((sub, subIdx) => {
                                    if (sub.type === 'space') {
                                      return <span key={subIdx}>{sub.value}</span>
                                    }
                                    const isSubReading =
                                      activeReadingWord?.paragraphIndex === idx &&
                                      activeReadingWord?.localWordIndex === sub.wordIndex
                                    return (
                                      <span
                                        key={subIdx}
                                        className={isSubReading ? 'underline decoration-2 underline-offset-4' : ''}
                                      >
                                        {sub.value}
                                      </span>
                                    )
                                  })}
                                </button>
                              )
                            }
                            const isReadingNow =
                              activeReadingWord?.paragraphIndex === idx &&
                              activeReadingWord?.localWordIndex === tok.wordIndex
                            if (tok.entry) {
                              const isActive =
                                selectedEntry?.word.toLowerCase() ===
                                tok.entry.word.toLowerCase()
                              return (
                                <button
                                  key={sIdx}
                                  type="button"
                                  data-active={isActive}
                                  data-highlighted={showHighlights}
                                  data-reading={isReadingNow}
                                  onClick={() => handleOpenWordCard(tok.entry!)}
                                  className="target-word-chip font-editorial inline align-baseline font-medium"
                                >
                                  {tok.value}
                                </button>
                              )
                            }
                            return (
                              <span
                                key={sIdx}
                                className={`reading-word ${
                                  isReadingNow ? 'reading-word-active' : ''
                                }`}
                              >
                                {tok.value}
                              </span>
                            )
                          })}
                        </p>

                        {showTranslation && p.zh && (
                          <p className="mt-2.5 text-[15px] leading-relaxed text-[var(--ink-muted)]">
                            {p.zh}
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
              ) : (
                <ClozeView lesson={lesson} />
              )}

              {/* Quiet, clean Word Bank at the bottom (clicking does NOT open word card) */}
              <section className="mt-14 pt-8 border-t border-[var(--line)]">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)] mb-5">
                  本课词汇表
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {lesson.wordEntries.map((entry) => {
                    const isStarred = starredSet.has(entry.word.toLowerCase())
                    return (
                      <div
                        key={entry.word}
                        className="flex items-start justify-between gap-3 rounded-xl border border-[var(--line)] bg-white px-4 py-3"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="font-editorial text-[19px] font-semibold text-[var(--ink)]">
                              {entry.word}
                            </span>
                            {entry.pos && (
                              <span className="text-xs text-[var(--forest)] font-medium">
                                {entry.pos}
                              </span>
                            )}
                            {entry.phonetic && (
                              <span className="text-xs font-mono text-[var(--ink-muted)]">
                                {entry.phonetic}
                              </span>
                            )}
                          </div>
                          <div className="text-sm text-[var(--ink-soft)] mt-0.5 leading-snug">
                            {entry.meaningZh}
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0 no-print">
                          {isSpeechSupported() && (
                            <button
                              type="button"
                              onClick={() => speakEnglish(entry.word, 0.88)}
                              className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--forest-soft)] hover:text-[var(--forest)] transition-colors cursor-pointer"
                              title="听发音"
                            >
                              <Volume2 className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleStar(entry)}
                            className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--amber-soft)] transition-colors cursor-pointer"
                            title={isStarred ? '从生词本移除' : '加入生词本'}
                          >
                            <Star
                              className={`h-4 w-4 ${
                                isStarred ? 'fill-[var(--amber)] text-[var(--amber)]' : ''
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>

              {/* Quiet Footer Actions */}
              <footer className="mt-10 pt-5 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-3 text-xs no-print">
                <div className="text-[var(--ink-muted)]">
                  {coverage.missing.length > 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-[#923f0d]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      本次遗漏：<strong className="font-mono">{coverage.missing.join(', ')}</strong>
                    </span>
                  ) : (
                    <span>点击文中橙色高亮词，可在右侧查看精解与造句</span>
                  )}
                </div>

                {isApiReady && (
                  <div className="flex items-center gap-2">
                    {canMakeEasier && (
                      <button
                        type="button"
                        onClick={handleEasierRewrite}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[var(--ink-soft)] hover:bg-black/5 hover:text-[var(--forest)] transition-colors cursor-pointer"
                      >
                        <ArrowDownRight className="h-3.5 w-3.5" />
                        更简单重写
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void runGenerate({
                          words: lesson.targetWords,
                          gradeStage: lesson.gradeStage,
                          genre: lesson.genre,
                          length: lesson.length,
                          topicHint: lesson.topicHint,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[var(--ink-soft)] hover:bg-black/5 hover:text-[#923f0d] transition-colors cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      换一篇
                    </button>
                  </div>
                )}
              </footer>
            </article>

            {/* Right Word Card Panel — ONLY appears when a highlighted word is clicked */}
            {viewMode === 'read' && selectedEntry && (
              <WordCardPanel
                entry={selectedEntry}
                isStarred={starredSet.has(selectedEntry.word.toLowerCase())}
                onToggleStar={handleToggleStar}
                onClose={() => setSelectedEntry(null)}
              />
            )}
          </div>
        )}
      </main>

      {/* Mobile Slide-over Composer Drawer */}
      {composerMobileOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-start bg-black/30 backdrop-blur-[1px] no-print"
          onClick={() => setComposerMobileOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-lg flex-col bg-[var(--bg-paper)] border-r border-[var(--line)] shadow-2xl animate-slide-in-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] px-6 py-4 bg-white">
              <h2 className="text-base font-bold text-[var(--ink)]">
                更换词表 / 重新生成
              </h2>
              <button
                type="button"
                onClick={() => setComposerMobileOpen(false)}
                className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] cursor-pointer"
                aria-label="关闭"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {renderComposerForm(true)}
            </div>
          </div>
        </div>
      )}

      {/* Modals & Drawers */}
      <SettingsModal
        open={settingsOpen}
        config={llmConfig}
        ttsConfig={ttsConfig}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveConfig}
      />

      <HistoryDrawer
        open={historyOpen}
        history={history}
        starredWords={starredWords}
        onClose={() => setHistoryOpen(false)}
        onSelectLesson={(item) => {
          handleStopReadAloud()
          setLesson(item)
          setViewMode('read')
          setShowTranslation(false)
          setSelectedEntry(null)
        }}
        onDeleteLesson={(id) =>
          setHistory((prev) => prev.filter((item) => item.id !== id))
        }
        onRemoveStarred={(word) =>
          setStarredWords((prev) =>
            prev.filter((w) => w.word.toLowerCase() !== word.toLowerCase()),
          )
        }
        onAddStarredToInput={(words) => {
          const merged = parseWordInput(`${wordText}, ${words.join(', ')}`)
          setWordText(merged.join(', '))
          if (lesson) {
            if (window.innerWidth >= 1024) {
              setComposerHovered(true)
            } else {
              setComposerMobileOpen(true)
            }
          }
        }}
        onImportData={handleImportData}
      />
    </div>
  )
}

export default App
