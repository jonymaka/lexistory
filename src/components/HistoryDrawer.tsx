import { useRef, useState } from 'react'
import {
  BookOpen,
  Clock,
  Download,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import type { GeneratedLesson, StarredWord } from '../types'
import { GRADE_STAGES } from '../data/presets'

interface HistoryDrawerProps {
  open: boolean
  history: GeneratedLesson[]
  starredWords: StarredWord[]
  onClose: () => void
  onSelectLesson: (lesson: GeneratedLesson) => void
  onDeleteLesson: (id: string) => void
  onRemoveStarred: (word: string) => void
  onAddStarredToInput: (words: string[]) => void
  onImportData: (data: {
    history?: GeneratedLesson[]
    starredWords?: StarredWord[]
  }) => void
}

export function HistoryDrawer({
  open,
  history,
  starredWords,
  onClose,
  onSelectLesson,
  onDeleteLesson,
  onRemoveStarred,
  onAddStarredToInput,
  onImportData,
}: HistoryDrawerProps) {
  const [tab, setTab] = useState<'history' | 'wordbook'>('history')
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  if (!open) return null

  const normalizedQuery = query.trim().toLowerCase()

  const filteredHistory = normalizedQuery
    ? history.filter(
        (item) =>
          item.title.toLowerCase().includes(normalizedQuery) ||
          item.titleZh.toLowerCase().includes(normalizedQuery) ||
          item.targetWords.some((w) => w.toLowerCase().includes(normalizedQuery)),
      )
    : history

  const filteredStarred = normalizedQuery
    ? starredWords.filter(
        (w) =>
          w.word.toLowerCase().includes(normalizedQuery) ||
          (w.meaningZh ?? '').toLowerCase().includes(normalizedQuery),
      )
    : starredWords

  const handleExport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'LexiStory',
      history,
      starredWords,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `lexistory-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    setNotice('已导出备份文件')
    window.setTimeout(() => setNotice(null), 2200)
  }

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as {
        history?: GeneratedLesson[]
        starredWords?: StarredWord[]
      }
      if (!Array.isArray(parsed.history) && !Array.isArray(parsed.starredWords)) {
        setNotice('文件格式无效，请选择 LexiStory 导出的 JSON 备份')
        return
      }
      onImportData({
        history: Array.isArray(parsed.history) ? parsed.history : undefined,
        starredWords: Array.isArray(parsed.starredWords)
          ? parsed.starredWords
          : undefined,
      })
      setNotice('备份已导入并合并')
      window.setTimeout(() => setNotice(null), 2500)
    } catch {
      setNotice('读取失败，请确认文件是有效的 JSON')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[1px] no-print"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col bg-[var(--bg-paper)] border-l border-[var(--line)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4 bg-[var(--bg-paper-soft)]">
          <h2 className="text-base font-semibold text-[var(--ink)]">
            学习记录与生词本
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] cursor-pointer"
            aria-label="关闭"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 bg-[var(--bg-paper-soft)]/50">
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => {
                setTab('history')
                setQuery('')
              }}
              className={`inline-flex items-center gap-1.5 border-b-2 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'history'
                  ? 'border-[var(--forest)] text-[var(--forest)]'
                  : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              历史短文 ({history.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('wordbook')
                setQuery('')
              }}
              className={`inline-flex items-center gap-1.5 border-b-2 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'wordbook'
                  ? 'border-[var(--amber)] text-[#8f4212]'
                  : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Star className="h-3.5 w-3.5" />
              生词本 ({starredWords.length})
            </button>
          </div>
        </div>

        {/* Search bar */}
        <div className="px-5 pt-4 pb-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                tab === 'history'
                  ? '搜索标题或包含的目标词...'
                  : '搜索生词或中文释义...'
              }
              className="h-9 w-full rounded-xl border border-[var(--line)] bg-white pl-9 pr-3 text-xs text-[var(--ink)] outline-none focus:border-[var(--forest)] focus:ring-2 focus:ring-[var(--forest)]/15"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3">
          {tab === 'history' ? (
            filteredHistory.length === 0 ? (
              <div className="py-12 text-center text-sm text-[var(--ink-muted)]">
                {history.length === 0
                  ? '还没有生成过短文，先输入几个单词试试吧。'
                  : '没有找到匹配的记录。'}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredHistory.map((item) => {
                  const stage = GRADE_STAGES.find((s) => s.id === item.gradeStage)
                  return (
                    <div
                      key={item.id}
                      className="group rounded-xl border border-[var(--line)] bg-white/80 p-3.5 hover:border-[var(--forest)]/50 transition-all"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectLesson(item)
                            onClose()
                          }}
                          className="text-left flex-1 cursor-pointer"
                        >
                          <div className="font-editorial text-base font-semibold text-[var(--ink)] group-hover:text-[var(--forest)]">
                            {item.title}
                          </div>
                          {item.titleZh && (
                            <div className="text-xs text-[var(--ink-muted)] mt-0.5">
                              {item.titleZh}
                            </div>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteLesson(item.id)}
                          className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] transition-colors cursor-pointer"
                          aria-label="删除"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
                        <span className="rounded bg-[var(--forest-soft)] px-1.5 py-0.5 text-[var(--forest)] font-medium">
                          {stage?.label ?? item.gradeStage}
                        </span>
                        <span className="rounded bg-[var(--bg-paper-soft)] px-1.5 py-0.5">
                          {item.targetWords.length} 词
                        </span>
                        <span>
                          {new Date(item.createdAt).toLocaleDateString('zh-CN')}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          ) : filteredStarred.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--ink-muted)]">
              <BookOpen className="h-8 w-8 mx-auto mb-2 opacity-40" />
              {starredWords.length === 0
                ? '点击正文中的高亮单词，点「加入生词」即可收集到这里。'
                : '没有找到匹配的生词。'}
            </div>
          ) : (
            <div className="space-y-3">
              {!normalizedQuery && (
                <button
                  type="button"
                  onClick={() => {
                    onAddStarredToInput(starredWords.map((w) => w.word))
                    onClose()
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--amber)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#b55c22] transition-colors cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  将全部生词带入输入框（滚动复习）
                </button>
              )}

              <div className="space-y-2">
                {filteredStarred.map((w) => (
                  <div
                    key={w.word}
                    className="flex items-start justify-between gap-2 rounded-xl border border-[var(--line)] bg-white/80 px-3.5 py-2.5"
                  >
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="font-editorial text-base font-semibold text-[var(--ink)]">
                          {w.word}
                        </span>
                        {w.phonetic && (
                          <span className="text-[11px] font-mono text-[var(--ink-muted)]">
                            {w.phonetic}
                          </span>
                        )}
                      </div>
                      {w.meaningZh && (
                        <div className="text-xs text-[var(--ink-soft)] mt-0.5">
                          {w.pos ? `${w.pos} ` : ''}
                          {w.meaningZh}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveStarred(w.word)}
                      className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                      aria-label="移除生词"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Backup / Restore */}
        <div className="border-t border-[var(--line)] bg-[var(--bg-paper-soft)] px-5 py-3 space-y-2">
          {notice && (
            <div className="text-[11px] text-center font-medium text-[var(--forest)]">
              {notice}
            </div>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="flex-1 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--line-strong)] bg-white text-[11px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-black/5 transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              导出备份 JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--line-strong)] bg-white text-[11px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-black/5 transition-colors cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              导入备份
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportFile}
            />
          </div>
        </div>
      </aside>
    </div>
  )
}
