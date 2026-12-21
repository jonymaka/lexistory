import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownRight,
  BookOpenText,
  CheckCircle2,
  History,
  Languages,
  Loader2,
  Maximize2,
  PanelLeftOpen,
  PenLine,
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
  GeneratedLesson,
  GenreId,
  GradeStageId,
  LengthId,
  LlmConfig,
  StarredWord,
  TtsConfig,
  WordEntry,
} from './types'
import { API_PRESETS, GENRES, GRADE_STAGES, LENGTHS } from './data/presets'
import {
  checkWordCoverage,
  countEnglishWords,
  parseWordInput,
  tokenizeParagraph,
} from './utils/words'
import { DEFAULT_LLM_CONFIG, generateLessonWithLlm } from './utils/llm'
import {
  DEFAULT_TTS_CONFIG,
  isSpeechSupported,
  setTtsConfig as applyTtsConfig,
  speakEnglish,
  stopSpeaking,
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
  const [composerOpen, setComposerOpen] = useState(true)
  const [showTranslation, setShowTranslation] = useState(true)
  const [selectedEntry, setSelectedEntry] = useState<WordEntry | null>(null)

  const [generating, setGenerating] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)

  const [speaking, setSpeaking] = useState(false)
  const [speakingParaIdx, setSpeakingParaIdx] = useState<number | null>(null)
  const [speechRate, setSpeechRate] = useState(0.95)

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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false)
        } else if (historyOpen) {
          setHistoryOpen(false)
        } else if (selectedEntry) {
          setSelectedEntry(null)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedEntry, settingsOpen, historyOpen])

  const parsedWords = useMemo(() => parseWordInput(wordText), [wordText])

  const activePreset = API_PRESETS.find((p) => p.id === llmConfig.providerId)
  const isApiReady =
    Boolean(llmConfig.baseUrl.trim() && llmConfig.model.trim()) &&
    (activePreset ? !activePreset.needsKey || Boolean(llmConfig.apiKey.trim()) : true)

  const coverage = useMemo(
    () =>
      lesson
        ? checkWordCoverage(lesson.targetWords, lesson.paragraphs, lesson.wordEntries)
        : { covered: [], missing: [] },
    [lesson],
  )
  const totalWordsCount = useMemo(
    () => (lesson ? countEnglishWords(lesson.paragraphs) : 0),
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
    setSpeakingParaIdx(null)
    setSelectedEntry(null)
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
    if (speaking && speakingParaIdx === null) {
      stopSpeaking()
      setSpeaking(false)
      return
    }
    const fullText = `${lesson.title}. ${lesson.paragraphs.map((p) => p.en).join(' ')}`
    setSpeaking(true)
    setSpeakingParaIdx(null)
    speakEnglish(fullText, speechRate, () => {
      setSpeaking(false)
      setSpeakingParaIdx(null)
    })
  }

  const handleSpeakParagraph = (idx: number, text: string) => {
    if (!isSpeechSupported()) return
    if (speaking && speakingParaIdx === idx) {
      stopSpeaking()
      setSpeaking(false)
      setSpeakingParaIdx(null)
      return
    }
    setSpeaking(true)
    setSpeakingParaIdx(idx)
    speakEnglish(text, speechRate, () => {
      setSpeaking(false)
      setSpeakingParaIdx(null)
    })
  }

  const cycleSpeechRate = () => {
    const rates = [0.75, 0.95, 1.15]
    const nextIdx = (rates.indexOf(speechRate) + 1) % rates.length
    setSpeechRate(rates[nextIdx])
    if (speaking && lesson) {
      stopSpeaking()
      const textToRead =
        speakingParaIdx !== null
          ? lesson.paragraphs[speakingParaIdx]?.en ?? ''
          : `${lesson.title}. ${lesson.paragraphs.map((p) => p.en).join(' ')}`
      speakEnglish(textToRead, rates[nextIdx], () => {
        setSpeaking(false)
        setSpeakingParaIdx(null)
      })
    }
  }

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

  const activeStageInfo = lesson
    ? GRADE_STAGES.find((s) => s.id === lesson.gradeStage)
    : null
  const activeGenreInfo = lesson
    ? GENRES.find((g) => g.id === lesson.genre)
    : null
  const canMakeEasier = lesson ? lesson.gradeStage !== 'primary-low' : false
  const showRightWordPanel = Boolean(lesson && viewMode === 'read')

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--bg-paper)]/92 backdrop-blur-md no-print">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 h-16">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--forest)] text-white shadow-sm">
              <BookOpenText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="text-[15px] font-bold tracking-tight text-[var(--ink)]">
                  词境成文
                </span>
                <span className="hidden sm:inline font-editorial italic text-sm text-[var(--forest)]">
                  LexiStory
                </span>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] truncate">
                面向学生的英文单词情景阅读练习册
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-white px-3 text-xs font-medium text-[var(--ink-soft)] hover:border-[var(--line-strong)] hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              <History className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">记录与生词</span>
              {starredWords.length > 0 && (
                <span className="rounded-full bg-[var(--amber-soft)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#8f4212]">
                  {starredWords.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                isApiReady
                  ? 'border-[var(--forest)]/30 bg-[var(--forest-soft)] text-[var(--forest)] hover:bg-[var(--forest-soft)]/80'
                  : 'border-[var(--amber)]/50 bg-[var(--amber-soft)] text-[#8f4212] hover:bg-[var(--amber-soft)]/80'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isApiReady ? 'bg-[var(--forest)]' : 'bg-[var(--amber)] animate-pulse'
                }`}
              />
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline max-w-[130px] truncate">
                {isApiReady ? llmConfig.model : 'API 配置'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 py-6">
        <div
          className={`flex flex-col lg:flex-row gap-5 items-start ${
            composerOpen || showRightWordPanel ? '' : 'justify-center'
          }`}
        >
          {/* Left Collapsible Composer Panel */}
          {composerOpen && (
            <section className="w-full lg:w-[300px] shrink-0 paper-sheet rounded-2xl p-5 space-y-4 no-print lg:sticky lg:top-24">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
                <span className="text-xs font-bold tracking-wide text-[var(--ink)]">
                  出题与词表设置
                </span>
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] transition-colors cursor-pointer"
                  title="收起设置栏，进入专注阅读"
                >
                  <Maximize2 className="h-3 w-3" />
                  收起
                </button>
              </div>

              {/* Step 1: Words */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-[var(--ink)]">
                    目标单词
                  </label>
                  <div className="flex items-center gap-1.5">
                    {parsedWords.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setWordText('')}
                        className="text-[11px] text-[var(--ink-muted)] hover:text-[var(--danger)] transition-colors cursor-pointer"
                      >
                        清空
                      </button>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-mono font-medium ${
                        parsedWords.length > 12
                          ? 'bg-[var(--amber-soft)] text-[#8f4212]'
                          : 'bg-[var(--forest-soft)] text-[var(--forest)]'
                      }`}
                    >
                      {parsedWords.length} 词
                    </span>
                  </div>
                </div>

                <textarea
                  rows={4}
                  value={wordText}
                  onChange={(e) => setWordText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault()
                      void runGenerate()
                    }
                  }}
                  placeholder="输入或粘贴英文单词&#10;支持空格、逗号、换行分隔&#10;（Cmd/Ctrl + Enter 快速生成）"
                  className="w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-sm font-mono leading-relaxed text-[var(--ink)] outline-none focus:border-[var(--forest)] focus:ring-2 focus:ring-[var(--forest)]/15 resize-y"
                />

                {parsedWords.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                    {parsedWords.map((w) => (
                      <span
                        key={w.toLowerCase()}
                        className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-paper-soft)] border border-[var(--line)] px-1.5 py-0.5 text-[11px] font-mono text-[var(--ink-soft)]"
                      >
                        {w}
                        <button
                          type="button"
                          onClick={() => handleRemoveParsedWord(w)}
                          className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                          aria-label={`移除 ${w}`}
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {parsedWords.length > 12 && (
                  <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-[var(--amber-soft)] px-2.5 py-2 text-[11px] text-[#8f4212]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>词数超过 12 个，建议拆分（每篇 6–10 词更好读）。</span>
                  </div>
                )}
              </div>

              {/* Step 2: Grade Stage */}
              <div className="pt-3 border-t border-[var(--line)]">
                <label className="block text-xs font-semibold text-[var(--ink)] mb-2">
                  学生学段
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {GRADE_STAGES.map((stage) => {
                    const active = gradeStage === stage.id
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        onClick={() => setGradeStage(stage.id)}
                        className={`rounded-xl border px-2.5 py-2 text-left transition-all cursor-pointer ${
                          active
                            ? 'border-[var(--forest)] bg-[var(--forest-soft)] text-[var(--forest)]'
                            : 'border-[var(--line)] bg-white text-[var(--ink-soft)] hover:border-[var(--line-strong)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold">{stage.label}</span>
                          <span className="text-[10px] font-mono opacity-75">
                            {stage.cefr}
                          </span>
                        </div>
                        <div className="text-[10px] opacity-75 mt-0.5">{stage.subLabel}</div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Step 3: Genre & Length */}
              <div className="pt-3 border-t border-[var(--line)] space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-2">
                    课文体裁
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {GENRES.map((g) => {
                      const active = genre === g.id
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setGenre(g.id)}
                          className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer truncate ${
                            active
                              ? 'border-[var(--forest)] bg-[var(--forest)] text-white'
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
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-2">
                    篇幅长度
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {LENGTHS.map((l) => {
                      const active = length === l.id
                      return (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => setLength(l.id)}
                          className={`rounded-lg border py-1.5 px-1.5 text-center transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--amber)] bg-[var(--amber-soft)] text-[#8f4212]'
                              : 'border-[var(--line)] bg-white text-[var(--ink-soft)] hover:border-[var(--line-strong)]'
                          }`}
                        >
                          <div className="text-[11px] font-semibold">{l.label}</div>
                          <div className="text-[10px] opacity-80">{l.range}</div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                    主题提示 <span className="font-normal text-[var(--ink-muted)]">（可选）</span>
                  </label>
                  <input
                    type="text"
                    value={topicHint}
                    onChange={(e) => setTopicHint(e.target.value)}
                    placeholder="如：露营、运动会、太空探险..."
                    className="h-9 w-full rounded-xl border border-[var(--line)] bg-white px-3 text-xs text-[var(--ink)] outline-none focus:border-[var(--forest)] focus:ring-2 focus:ring-[var(--forest)]/15"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                onClick={() => void runGenerate()}
                disabled={generating}
                className="h-10 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--forest)] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[var(--forest-hover)] disabled:opacity-60 transition-all cursor-pointer"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在生成课文...
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" />
                    生成英文短文
                  </>
                )}
              </button>
            </section>
          )}

          {/* Center Reading Workbook Sheet */}
          <article
            className={`w-full min-w-0 paper-sheet rounded-2xl print-article transition-all ${
              composerOpen || showRightWordPanel ? 'flex-1' : 'max-w-[820px]'
            }`}
          >
            {/* Top Standardized Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 sm:px-7 py-3.5 bg-[var(--bg-paper-soft)]/55 rounded-t-2xl no-print">
              <div className="flex items-center gap-2">
                {!composerOpen && (
                  <button
                    type="button"
                    onClick={() => setComposerOpen(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-white px-3 text-xs font-medium text-[var(--ink-soft)] hover:border-[var(--forest)]/40 hover:text-[var(--forest)] transition-colors cursor-pointer"
                  >
                    <PanelLeftOpen className="h-3.5 w-3.5" />
                    编辑词表
                  </button>
                )}

                {lesson && (
                  <div className="inline-flex h-9 items-center rounded-xl bg-white p-1 border border-[var(--line)]">
                    <button
                      type="button"
                      onClick={() => setViewMode('read')}
                      className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all cursor-pointer ${
                        viewMode === 'read'
                          ? 'bg-[var(--forest-soft)] text-[var(--forest)]'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <BookOpenText className="h-3.5 w-3.5" />
                      精读
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('cloze')
                        setSelectedEntry(null)
                      }}
                      className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all cursor-pointer ${
                        viewMode === 'cloze'
                          ? 'bg-[var(--amber-soft)] text-[#8f4212]'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <PenLine className="h-3.5 w-3.5" />
                      挖空自测
                    </button>
                  </div>
                )}
              </div>

              {lesson && (
                <div className="flex items-center gap-2">
                  {viewMode === 'read' && (
                    <button
                      type="button"
                      onClick={() => setShowTranslation((v) => !v)}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors cursor-pointer ${
                        showTranslation
                          ? 'border-[var(--forest)]/30 bg-[var(--forest-soft)] text-[var(--forest)]'
                          : 'border-[var(--line)] bg-white text-[var(--ink-soft)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <Languages className="h-3.5 w-3.5" />
                      <span>译文</span>
                    </button>
                  )}

                  {isSpeechSupported() && (
                    <div className="inline-flex h-9 items-center rounded-xl border border-[var(--line)] bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={handleToggleReadAloud}
                        className="inline-flex h-full items-center gap-1.5 px-3 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-paper-soft)] transition-colors cursor-pointer"
                      >
                        {speaking && speakingParaIdx === null ? (
                          <>
                            <Square className="h-3 w-3 fill-[var(--danger)] text-[var(--danger)]" />
                            <span>停止</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5 text-[var(--forest)]" />
                            <span>全文朗读</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={cycleSpeechRate}
                        className="h-full border-l border-[var(--line)] px-2 text-[11px] font-mono text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--bg-paper-soft)] cursor-pointer"
                        title="切换朗读语速"
                      >
                        {speechRate}x
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-white px-3 text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:border-[var(--line-strong)] transition-colors cursor-pointer"
                    title="打印 A4 学习单"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">打印</span>
                  </button>
                </div>
              )}
            </div>

            {/* Inner Reading Body */}
            <div className="px-6 sm:px-9 py-7 sm:py-9">
              {generating ? (
                <div className="max-w-[66ch] mx-auto py-8 space-y-6 animate-pulse">
                  <div className="flex items-center gap-2 text-xs font-medium text-[var(--forest)]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在按「{GRADE_STAGES.find((s) => s.id === gradeStage)?.label}」难度生成短文与单词精解…
                  </div>
                  <div className="h-9 w-2/3 rounded-lg bg-[var(--line)]/60" />
                  <div className="space-y-3 pt-4 border-t border-[var(--line)]">
                    <div className="h-4 w-full rounded bg-[var(--line)]/55" />
                    <div className="h-4 w-11/12 rounded bg-[var(--line)]/55" />
                    <div className="h-4 w-4/5 rounded bg-[var(--line)]/55" />
                  </div>
                  <div className="space-y-3 pt-2">
                    <div className="h-4 w-full rounded bg-[var(--line)]/45" />
                    <div className="h-4 w-10/12 rounded bg-[var(--line)]/45" />
                    <div className="h-4 w-3/4 rounded bg-[var(--line)]/45" />
                  </div>
                </div>
              ) : !lesson ? (
                /* Empty State */
                <div className="max-w-lg mx-auto py-16 text-center space-y-5">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--forest-soft)] text-[var(--forest)]">
                    <BookOpenText className="h-7 w-7" />
                  </div>
                  <div className="space-y-2">
                    <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[var(--ink)]">
                      把所学单词编成一篇好读的课文
                    </h1>
                    <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
                      在左侧输入英文单词，选择学生学段与体裁，点击「生成英文短文」即可开始精读、点读、查词精解与挖空自测。
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                    {!isApiReady && (
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(true)}
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--amber)] px-4 text-xs font-semibold text-white hover:bg-[#b55c22] transition-colors cursor-pointer"
                      >
                        <Settings className="h-4 w-4" />
                        先配置大模型 API
                      </button>
                    )}
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setHistoryOpen(true)}
                        className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--line-strong)] bg-white px-4 text-xs font-semibold text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-black/5 transition-colors cursor-pointer"
                      >
                        <History className="h-4 w-4" />
                        打开历史短文 ({history.length})
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {/* Print-only student header */}
                  <div className="print-only mb-6 border-b border-neutral-300 pb-3 text-xs text-neutral-700">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-black">
                        词境成文 · 英语情景阅读学习单
                      </span>
                      <span>姓名：__________　班级：________　日期：__________</span>
                    </div>
                  </div>

                  {/* Lesson Title & Meta */}
                  <header className="max-w-[66ch] mx-auto">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] mb-3">
                      <span className="rounded-md bg-[var(--forest-soft)] px-2 py-0.5 font-semibold text-[var(--forest)]">
                        {activeStageInfo?.label} · {activeStageInfo?.cefr}
                      </span>
                      <span className="rounded-md bg-[var(--bg-paper-soft)] border border-[var(--line)] px-2 py-0.5 text-[var(--ink-soft)]">
                        {activeGenreInfo?.label}
                      </span>
                      <span className="rounded-md bg-[var(--bg-paper-soft)] border border-[var(--line)] px-2 py-0.5 font-mono text-[var(--ink-muted)]">
                        {totalWordsCount} words
                      </span>
                    </div>

                    <h1 className="font-editorial text-3xl sm:text-[36px] font-semibold tracking-tight text-[var(--ink)] leading-[1.18]">
                      {lesson.title}
                    </h1>
                    {lesson.titleZh && (showTranslation || viewMode === 'cloze') && (
                      <p className="mt-2 text-sm text-[var(--ink-muted)]">
                        {lesson.titleZh}
                      </p>
                    )}

                    {/* Status & Quick Rewrite Bar */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pb-5 border-b border-[var(--line)] text-xs no-print">
                      {coverage.missing.length === 0 ? (
                        <span className="inline-flex items-center gap-1.5 text-[var(--forest)] font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          目标词全覆盖（{coverage.covered.length}/{lesson.targetWords.length}）
                        </span>
                      ) : (
                        <div className="inline-flex flex-wrap items-center gap-2 text-[#8f4212]">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            遗漏：<strong className="font-mono">{coverage.missing.join(', ')}</strong>
                          </span>
                        </div>
                      )}

                      <div className="flex items-center gap-1.5">
                        {isApiReady && canMakeEasier && (
                          <button
                            type="button"
                            onClick={handleEasierRewrite}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--ink-soft)] hover:border-[var(--forest)]/40 hover:text-[var(--forest)] transition-colors cursor-pointer"
                            title="降一档难度并缩短篇幅重新生成"
                          >
                            <ArrowDownRight className="h-3 w-3" />
                            更简单重写
                          </button>
                        )}
                        {isApiReady && (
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
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--ink-soft)] hover:border-[var(--amber)] hover:text-[#8f4212] transition-colors cursor-pointer"
                          >
                            <RefreshCw className="h-3 w-3" />
                            换一篇
                          </button>
                        )}
                      </div>
                    </div>
                  </header>

                  {/* Reading / Cloze Body */}
                  <div className="max-w-[66ch] mx-auto mt-7">
                    {viewMode === 'read' ? (
                      <div className="space-y-6">
                        {lesson.paragraphs.map((p, idx) => {
                          const segments = tokenizeParagraph(p.en, lesson.wordEntries)
                          const isThisParaSpeaking =
                            speaking && speakingParaIdx === idx
                          return (
                            <div
                              key={idx}
                              className={`grid grid-cols-[auto_1fr] gap-3 items-start rounded-xl px-2 -mx-2 py-1.5 transition-colors ${
                                isThisParaSpeaking ? 'bg-[var(--forest-soft)]/55' : ''
                              }`}
                            >
                              <div className="flex flex-col items-center gap-1 pt-1.5 no-print">
                                <span className="text-[11px] font-mono text-[var(--ink-muted)]/75 select-none">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                {isSpeechSupported() && (
                                  <button
                                    type="button"
                                    onClick={() => handleSpeakParagraph(idx, p.en)}
                                    className={`rounded-md p-1 transition-colors cursor-pointer ${
                                      isThisParaSpeaking
                                        ? 'text-[var(--forest)] bg-white shadow-xs'
                                        : 'text-[var(--ink-muted)]/60 hover:text-[var(--forest)] hover:bg-[var(--forest-soft)]'
                                    }`}
                                    title={isThisParaSpeaking ? '停止本段朗读' : '朗读本段'}
                                  >
                                    {isThisParaSpeaking ? (
                                      <Square className="h-2.5 w-2.5 fill-current" />
                                    ) : (
                                      <Volume2 className="h-3 w-3" />
                                    )}
                                  </button>
                                )}
                              </div>

                              <div className="space-y-2">
                                <p className="font-editorial text-[20px] sm:text-[21px] leading-[1.95] text-[var(--ink)] m-0">
                                  {segments.map((seg, sIdx) => {
                                    if (seg.type === 'word' && seg.entry) {
                                      const isActive =
                                        selectedEntry?.word.toLowerCase() ===
                                        seg.entry.word.toLowerCase()
                                      return (
                                        <button
                                          key={sIdx}
                                          type="button"
                                          data-active={isActive}
                                          onClick={() => setSelectedEntry(seg.entry!)}
                                          className="target-word-chip font-editorial inline align-baseline font-medium"
                                        >
                                          {seg.value}
                                        </button>
                                      )
                                    }
                                    return <span key={sIdx}>{seg.value}</span>
                                  })}
                                </p>
                                {showTranslation && p.zh && (
                                  <p className="text-[14px] leading-relaxed text-[var(--ink-muted)] pl-3 border-l-2 border-[var(--line-strong)]">
                                    {p.zh}
                                  </p>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <ClozeView lesson={lesson} />
                    )}
                  </div>

                  {/* Standardized Word Bank Glossary (clicking rows does NOT open word card) */}
                  <section className="max-w-[66ch] mx-auto mt-10 pt-6 border-t border-[var(--line)]">
                    <div className="flex items-baseline justify-between mb-4">
                      <h2 className="text-sm font-bold text-[var(--ink)]">
                        本课词汇表（Word Bank）
                      </h2>
                      <span className="text-[11px] font-mono text-[var(--ink-muted)]">
                        {lesson.wordEntries.length} words
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {lesson.wordEntries.map((entry) => {
                        const isStarred = starredSet.has(entry.word.toLowerCase())
                        return (
                          <div
                            key={entry.word}
                            className="flex items-start justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg-paper-soft)]/45 px-3.5 py-2.5"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-baseline gap-2 flex-wrap">
                                <span className="font-editorial text-[17px] font-semibold text-[var(--ink)]">
                                  {entry.word}
                                </span>
                                {entry.pos && (
                                  <span className="text-[11px] text-[var(--forest)] font-medium">
                                    {entry.pos}
                                  </span>
                                )}
                                {entry.phonetic && (
                                  <span className="text-[11px] font-mono text-[var(--ink-muted)]">
                                    {entry.phonetic}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-[var(--ink-soft)] mt-0.5 leading-snug">
                                {entry.meaningZh}
                              </div>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0 no-print">
                              {isSpeechSupported() && (
                                <button
                                  type="button"
                                  onClick={() => speakEnglish(entry.word, 0.88)}
                                  className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--forest-soft)] hover:text-[var(--forest)] transition-colors cursor-pointer"
                                  title="听发音"
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleToggleStar(entry)}
                                className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--amber-soft)] transition-colors cursor-pointer"
                                title={isStarred ? '从生词本移除' : '加入生词本'}
                              >
                                <Star
                                  className={`h-3.5 w-3.5 ${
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
                </>
              )}
            </div>
          </article>

          {/* Right Docked Word Card Panel (only shown in reading mode when a lesson exists) */}
          {showRightWordPanel && (
            <WordCardPanel
              entry={selectedEntry}
              isStarred={
                selectedEntry
                  ? starredSet.has(selectedEntry.word.toLowerCase())
                  : false
              }
              onToggleStar={handleToggleStar}
              onClose={() => setSelectedEntry(null)}
            />
          )}
        </div>
      </main>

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
          setLesson(item)
          setViewMode('read')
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
          setComposerOpen(true)
        }}
        onImportData={handleImportData}
      />
    </div>
  )
}

export default App
