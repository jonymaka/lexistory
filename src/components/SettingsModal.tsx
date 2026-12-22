import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Server,
  ShieldCheck,
  Volume2,
  X,
  AlertCircle,
} from 'lucide-react'
import type { LlmConfig, TtsConfig, TtsEngineId } from '../types'
import { API_PRESETS, GOOGLE_VOICES, MICROSOFT_VOICES } from '../data/presets'
import { fetchAvailableModels, testLlmConnection } from '../utils/llm'
import { speakEnglish, stopSpeaking } from '../utils/tts'

interface SettingsModalProps {
  open: boolean
  config: LlmConfig
  ttsConfig: TtsConfig
  onClose: () => void
  onSave: (config: LlmConfig, ttsConfig: TtsConfig) => void
}

export function SettingsModal({
  open,
  config,
  ttsConfig,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<LlmConfig>(config)
  const [ttsDraft, setTtsDraft] = useState<TtsConfig>(ttsConfig)
  const [showKey, setShowKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [fetchingModels, setFetchingModels] = useState(false)
  const [availableModels, setAvailableModels] = useState<string[]>([])
  const [modelsFeedback, setModelsFeedback] = useState<{
    ok: boolean
    message: string
  } | null>(null)
  const [previewingTts, setPreviewingTts] = useState(false)
  const [testResult, setTestResult] = useState<{
    ok: boolean
    message: string
  } | null>(null)

  useEffect(() => {
    if (open) {
      setDraft({ ...config, providerId: 'custom' })
      setTtsDraft(ttsConfig)
      setTestResult(null)
      setModelsFeedback(null)
    }
  }, [open, config, ttsConfig])

  if (!open) return null

  const customPreset = API_PRESETS[0]

  const handleFetchModels = async () => {
    setFetchingModels(true)
    setModelsFeedback(null)
    try {
      const models = await fetchAvailableModels(draft)
      setAvailableModels(models)
      if (!draft.model.trim() && models[0]) {
        setDraft((prev) => ({ ...prev, model: models[0] }))
      }
      setModelsFeedback({
        ok: true,
        message: `已获取 ${models.length} 个模型，可在下方下拉框选择`,
      })
    } catch (err) {
      setModelsFeedback({
        ok: false,
        message: err instanceof Error ? err.message : '获取模型列表失败',
      })
    } finally {
      setFetchingModels(false)
    }
  }

  const handleSelectTtsEngine = (engine: TtsEngineId) => {
    stopSpeaking()
    setPreviewingTts(false)
    if (engine === 'microsoft') {
      setTtsDraft({ engine, voice: MICROSOFT_VOICES[0].id })
    } else if (engine === 'google') {
      setTtsDraft({ engine, voice: GOOGLE_VOICES[0].id })
    } else {
      setTtsDraft({ engine, voice: 'auto' })
    }
  }

  const handlePreviewVoice = () => {
    if (previewingTts) {
      stopSpeaking()
      setPreviewingTts(false)
      return
    }
    setPreviewingTts(true)
    speakEnglish(
      'Hello! Welcome to LexiStory. Let us read this short story together.',
      0.95,
      () => setPreviewingTts(false),
      ttsDraft,
    )
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await testLlmConnection(draft)
      setTestResult({
        ok: true,
        message: `连接成功！模型 ${res.model} 响应耗时 ${res.latencyMs}ms`,
      })
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : '连接失败，请检查配置',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleSave = () => {
    stopSpeaking()
    onSave(draft, ttsDraft)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px] no-print"
      onClick={onClose}
    >
      <div
        className="paper-sheet animate-fade-in-up w-full max-w-xl rounded-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--line)] px-6 py-4 bg-[var(--bg-paper-soft)]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--forest-soft)] text-[var(--forest)]">
              <Server className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--ink)]">
                模型与语音配置
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                通用 OpenAI 兼容 API · 微软 / 谷歌免费语音
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] transition-colors cursor-pointer"
            aria-label="关闭"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto px-6 py-5 space-y-5">
          {/* Single Custom Interface */}
          <div className="rounded-xl border border-[var(--forest)]/30 bg-[var(--forest-soft)]/60 px-3.5 py-2.5">
            <div className="text-xs font-semibold text-[var(--forest)]">
              {customPreset.name}
            </div>
            <p className="mt-1 text-[11px] text-[var(--ink-soft)] leading-relaxed m-0">
              {customPreset.hint}
            </p>
          </div>

          {/* Base URL */}
          <div>
            <label className="block text-xs font-semibold text-[var(--ink-soft)] mb-1.5">
              Base URL
            </label>
            <input
              type="text"
              value={draft.baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
              placeholder="https://api.deepseek.com/v1"
              className="w-full rounded-xl border border-[var(--line)] bg-white px-3.5 py-2.5 text-sm font-mono text-[var(--ink)] outline-none focus:border-[var(--forest)] focus:ring-2 focus:ring-[var(--forest)]/15"
            />
          </div>

          {/* API Key */}
          <div>
            <label className="block text-xs font-semibold text-[var(--ink-soft)] mb-1.5">
              API Key{' '}
              <span className="font-normal text-[var(--ink-muted)]">（本地服务可留空）</span>
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder="sk-..."
                className="w-full rounded-xl border border-[var(--line)] bg-white pl-3.5 pr-10 py-2.5 text-sm font-mono text-[var(--ink)] outline-none focus:border-[var(--forest)] focus:ring-2 focus:ring-[var(--forest)]/15"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                aria-label={showKey ? '隐藏密钥' : '显示密钥'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Model & Temperature */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--ink-soft)]">
                  模型名称 (Model)
                </label>
                <button
                  type="button"
                  onClick={() => void handleFetchModels()}
                  disabled={fetchingModels || !draft.baseUrl.trim()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--line-strong)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--forest)] hover:bg-[var(--forest-soft)] hover:border-[var(--forest)]/40 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {fetchingModels ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  {fetchingModels ? '获取中...' : '获取模型'}
                </button>
              </div>
              <input
                type="text"
                value={draft.model}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                placeholder="输入模型名或点击「获取模型」选择"
                className="w-full rounded-xl border border-[var(--line)] bg-white px-3.5 py-2.5 text-sm font-mono text-[var(--ink)] outline-none focus:border-[var(--forest)] focus:ring-2 focus:ring-[var(--forest)]/15"
              />
              {availableModels.length > 0 && (
                <select
                  value={availableModels.includes(draft.model) ? draft.model : ''}
                  onChange={(e) => {
                    if (e.target.value) setDraft({ ...draft, model: e.target.value })
                  }}
                  className="w-full rounded-xl border border-[var(--forest)]/30 bg-[var(--forest-soft)]/50 px-3 py-2 text-xs font-mono text-[var(--ink)] outline-none focus:border-[var(--forest)] cursor-pointer"
                  aria-label="选择获取到的模型"
                >
                  <option value="">-- 从 {availableModels.length} 个可用模型中选择 --</option>
                  {availableModels.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              )}
              {modelsFeedback && (
                <p
                  className={`text-[11px] m-0 ${
                    modelsFeedback.ok ? 'text-[var(--forest)]' : 'text-[var(--danger)]'
                  }`}
                >
                  {modelsFeedback.message}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[var(--ink-soft)]">
                  创意度 (Temperature)
                </label>
                <span className="text-xs font-mono text-[var(--forest)]">
                  {draft.temperature.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1.0}
                step={0.1}
                value={draft.temperature}
                onChange={(e) =>
                  setDraft({ ...draft, temperature: Number(e.target.value) })
                }
                className="w-full accent-[var(--forest)] mt-2"
              />
              <div className="flex justify-between text-[10px] text-[var(--ink-muted)]">
                <span>更严谨稳定</span>
                <span>更活泼有创意</span>
              </div>
            </div>
          </div>

          {/* Transport mode */}
          <div>
            <label className="block text-xs font-semibold text-[var(--ink-soft)] mb-1.5">
              大模型请求通道
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, transport: 'proxy' })}
                className={`rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                  draft.transport === 'proxy'
                    ? 'border-[var(--forest)] bg-[var(--forest-soft)] text-[var(--forest)]'
                    : 'border-[var(--line)] bg-white/70 text-[var(--ink-soft)]'
                }`}
              >
                <div className="text-xs font-semibold">本地代理（推荐）</div>
                <div className="text-[11px] opacity-80">走开发服务器转发，避免 CORS 跨域</div>
              </button>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, transport: 'direct' })}
                className={`rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                  draft.transport === 'direct'
                    ? 'border-[var(--forest)] bg-[var(--forest-soft)] text-[var(--forest)]'
                    : 'border-[var(--line)] bg-white/70 text-[var(--ink-soft)]'
                }`}
              >
                <div className="text-xs font-semibold">浏览器直连</div>
                <div className="text-[11px] opacity-80">适用于纯静态部署且支持跨域的 API</div>
              </button>
            </div>
          </div>

          {/* Free TTS Engine Settings */}
          <div className="pt-4 border-t border-[var(--line)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
                <Volume2 className="h-4 w-4 text-[var(--forest)]" />
                免费语音朗读引擎（TTS）
              </label>
              <button
                type="button"
                onClick={handlePreviewVoice}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--line-strong)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--ink-soft)] hover:text-[var(--forest)] hover:border-[var(--forest)]/40 transition-colors cursor-pointer"
              >
                <Volume2 className="h-3 w-3" />
                {previewingTts ? '停止试听' : '试听音色'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleSelectTtsEngine('microsoft')}
                className={`rounded-xl border px-2.5 py-2 text-left transition-all cursor-pointer ${
                  ttsDraft.engine === 'microsoft'
                    ? 'border-[var(--forest)] bg-[var(--forest-soft)] text-[var(--forest)]'
                    : 'border-[var(--line)] bg-white/70 text-[var(--ink-soft)]'
                }`}
              >
                <div className="text-xs font-semibold">微软 Edge</div>
                <div className="text-[10px] opacity-80">神经语音·推荐</div>
              </button>
              <button
                type="button"
                onClick={() => handleSelectTtsEngine('google')}
                className={`rounded-xl border px-2.5 py-2 text-left transition-all cursor-pointer ${
                  ttsDraft.engine === 'google'
                    ? 'border-[var(--forest)] bg-[var(--forest-soft)] text-[var(--forest)]'
                    : 'border-[var(--line)] bg-white/70 text-[var(--ink-soft)]'
                }`}
              >
                <div className="text-xs font-semibold">谷歌在线</div>
                <div className="text-[10px] opacity-80">Google 免费版</div>
              </button>
              <button
                type="button"
                onClick={() => handleSelectTtsEngine('browser')}
                className={`rounded-xl border px-2.5 py-2 text-left transition-all cursor-pointer ${
                  ttsDraft.engine === 'browser'
                    ? 'border-[var(--forest)] bg-[var(--forest-soft)] text-[var(--forest)]'
                    : 'border-[var(--line)] bg-white/70 text-[var(--ink-soft)]'
                }`}
              >
                <div className="text-xs font-semibold">浏览器原生</div>
                <div className="text-[10px] opacity-80">离线兜底可用</div>
              </button>
            </div>

            {ttsDraft.engine === 'microsoft' && (
              <div className="space-y-1.5">
                <span className="text-[11px] text-[var(--ink-muted)]">选择微软音色：</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {MICROSOFT_VOICES.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setTtsDraft({ ...ttsDraft, voice: v.id })}
                      className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors cursor-pointer ${
                        ttsDraft.voice === v.id
                          ? 'border-[var(--amber)] bg-[var(--amber-soft)] text-[#8f4212] font-medium'
                          : 'border-[var(--line)] bg-white text-[var(--ink-soft)] hover:border-[var(--line-strong)]'
                      }`}
                    >
                      <span className="opacity-75 mr-1.5">{v.accent}</span>
                      <span>{v.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {ttsDraft.engine === 'google' && (
              <div className="space-y-1.5">
                <span className="text-[11px] text-[var(--ink-muted)]">选择谷歌口音：</span>
                <div className="grid grid-cols-2 gap-2">
                  {GOOGLE_VOICES.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setTtsDraft({ ...ttsDraft, voice: v.id })}
                      className={`rounded-lg border px-3 py-1.5 text-left text-[11px] transition-colors cursor-pointer ${
                        ttsDraft.voice === v.id
                          ? 'border-[var(--amber)] bg-[var(--amber-soft)] text-[#8f4212] font-medium'
                          : 'border-[var(--line)] bg-white text-[var(--ink-soft)] hover:border-[var(--line-strong)]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[11px] text-[var(--ink-muted)]">
              提示：微软/谷歌在线免费语音经由本地 <code className="font-mono">/api/tts</code> 转发合成，若当前网络不可达会自动回退至浏览器原生朗读。
            </p>
          </div>

          {/* Privacy note */}
          <div className="flex items-start gap-2 rounded-xl bg-[var(--bg-paper-soft)] border border-[var(--line)] px-3.5 py-2.5 text-xs text-[var(--ink-soft)]">
            <ShieldCheck className="h-4 w-4 text-[var(--forest)] shrink-0 mt-0.5" />
            <span>
              你的 API Key 与语音偏好仅保存在当前浏览器 <code className="font-mono text-[11px]">localStorage</code> 中，不会上传至任何第三方服务器。
            </span>
          </div>

          {/* Test feedback */}
          {testResult && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                testResult.ok
                  ? 'border-[var(--forest)]/30 bg-[var(--forest-soft)] text-[var(--forest)]'
                  : 'border-[var(--danger)]/30 bg-[var(--danger-soft)] text-[var(--danger)]'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span className="break-all">{testResult.message}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--line)] bg-[var(--bg-paper-soft)] px-6 py-3.5">
          <button
            type="button"
            onClick={handleTest}
            disabled={testing || !draft.baseUrl.trim() || !draft.model.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line-strong)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-black/5 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {testing ? '测试中...' : '测试 LLM 连接'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-medium text-[var(--ink-soft)] hover:bg-black/5 transition-colors cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl bg-[var(--forest)] px-5 py-2 text-xs font-semibold text-white hover:bg-[var(--forest-hover)] transition-colors cursor-pointer"
            >
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
