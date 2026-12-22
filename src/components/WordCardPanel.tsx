import { Star, Volume2, X } from 'lucide-react'
import type { WordEntry } from '../types'
import { isSpeechSupported, speakEnglish } from '../utils/tts'

interface WordCardPanelProps {
  entry: WordEntry | null
  isStarred: boolean
  onToggleStar: (entry: WordEntry) => void
  onClose: () => void
}

export function WordCardPanel({
  entry,
  isStarred,
  onToggleStar,
  onClose,
}: WordCardPanelProps) {
  if (!entry) return null

  const collocations = entry.collocations ?? []
  const examples = entry.examples ?? []

  return (
    <aside
      className="w-full lg:w-[340px] shrink-0 bg-white border border-[var(--line)] rounded-2xl shadow-lg overflow-hidden no-print lg:sticky lg:top-20 animate-slide-in-right"
      aria-label={`单词精解 ${entry.word}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] bg-[var(--bg-paper-soft)]/70 px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3 className="font-editorial text-[28px] font-semibold text-[var(--ink)] leading-none">
              {entry.word}
            </h3>
            {entry.pos && (
              <span className="rounded-md bg-[var(--forest-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--forest)]">
                {entry.pos}
              </span>
            )}
          </div>

          <div className="mt-2 flex items-center gap-2 flex-wrap">
            {entry.phonetic && (
              <span className="text-xs font-mono text-[var(--ink-soft)]">
                {entry.phonetic}
              </span>
            )}
            {isSpeechSupported() && (
              <button
                type="button"
                onClick={() => speakEnglish(entry.word, 0.88)}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--forest)] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[var(--forest-hover)] transition-colors cursor-pointer"
              >
                <Volume2 className="h-3 w-3" />
                读音
              </button>
            )}
          </div>

          {entry.usedForm && entry.usedForm.toLowerCase() !== entry.word.toLowerCase() && (
            <div className="mt-2 text-[11px] text-[#923f0d]">
              文中变形：<strong className="font-semibold">{entry.usedForm}</strong>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] transition-colors cursor-pointer shrink-0"
          aria-label="关闭单词精解"
        >
          <X className="h-4.5 w-4.5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="p-5 space-y-5 max-h-[calc(100vh-190px)] overflow-y-auto">
        {/* Meaning */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
            释义
          </div>
          <div className="text-base font-semibold text-[var(--ink)] leading-snug">
            {entry.meaningZh || '暂无释义'}
          </div>
          {entry.tip && (
            <p className="mt-1.5 text-xs text-[var(--ink-soft)] leading-relaxed">
              {entry.tip}
            </p>
          )}
        </div>

        {/* Collocations */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)] mb-2">
            常用短语 / 搭配
          </div>
          {collocations.length > 0 ? (
            <ul className="space-y-2 m-0 p-0 list-none">
              {collocations.map((item, idx) => (
                <li
                  key={idx}
                  className="rounded-xl bg-[var(--bg-paper-soft)]/80 px-3.5 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[13px] font-semibold text-[var(--forest)]">
                    <span>{item.en}</span>
                    {isSpeechSupported() && (
                      <button
                        type="button"
                        onClick={() => speakEnglish(item.en, 0.9)}
                        className="text-[var(--ink-muted)] hover:text-[var(--forest)] cursor-pointer shrink-0"
                        title="朗读短语"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {item.zh && (
                    <div className="text-xs text-[var(--ink-soft)] mt-0.5">{item.zh}</div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[var(--ink-muted)]">暂无短语搭配</p>
          )}
        </div>

        {/* Three Example Sentences */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)] mb-2">
            例句造句
          </div>
          {examples.length > 0 ? (
            <ol className="space-y-2.5 m-0 p-0 list-none">
              {examples.map((ex, idx) => (
                <li
                  key={idx}
                  className="rounded-xl border border-[var(--line)] bg-white px-3.5 py-3 space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-editorial text-[15px] leading-snug text-[var(--ink)] m-0">
                      <span className="font-sans text-[11px] font-mono text-[var(--ink-muted)] mr-1.5">
                        {idx + 1}.
                      </span>
                      {ex.en}
                    </p>
                    {isSpeechSupported() && (
                      <button
                        type="button"
                        onClick={() => speakEnglish(ex.en, 0.92)}
                        className="text-[var(--ink-muted)] hover:text-[var(--forest)] cursor-pointer shrink-0 mt-0.5"
                        title="朗读例句"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {ex.zh && (
                    <p className="text-xs leading-relaxed text-[var(--ink-muted)] m-0 pl-4">
                      {ex.zh}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-[var(--ink-muted)]">暂无造句</p>
          )}
        </div>

        {/* Star Action */}
        <button
          type="button"
          onClick={() => onToggleStar(entry)}
          className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
            isStarred
              ? 'border-[var(--amber)] bg-[var(--amber-soft)] text-[#923f0d]'
              : 'border-[var(--line-strong)] bg-white text-[var(--ink-soft)] hover:bg-black/5'
          }`}
        >
          <Star
            className={`h-3.5 w-3.5 ${
              isStarred ? 'fill-[var(--amber)] text-[var(--amber)]' : ''
            }`}
          />
          {isStarred ? '已收藏到生词本' : '收藏到生词本'}
        </button>
      </div>
    </aside>
  )
}
