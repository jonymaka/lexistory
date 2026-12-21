import { BookMarked, Star, Volume2, X } from 'lucide-react'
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
  if (!entry) {
    return (
      <aside className="w-full lg:w-[320px] shrink-0 paper-sheet rounded-2xl p-5 no-print lg:sticky lg:top-24">
        <div className="flex items-center gap-2 pb-3 border-b border-[var(--line)]">
          <BookMarked className="h-4 w-4 text-[var(--forest)]" />
          <h2 className="text-xs font-bold tracking-wide text-[var(--ink)]">
            单词精解栏
          </h2>
        </div>
        <div className="py-10 text-center space-y-2">
          <p className="text-xs font-medium text-[var(--ink-soft)]">
            点击精读课文中的高亮单词
          </p>
          <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
            这里将显示该词的词性、读音、释义、常用短语搭配及三个情景造句。
          </p>
        </div>
      </aside>
    )
  }

  const collocations = entry.collocations ?? []
  const examples = entry.examples ?? []

  return (
    <aside
      className="w-full lg:w-[320px] shrink-0 paper-sheet rounded-2xl overflow-hidden no-print lg:sticky lg:top-24 border-[var(--amber-border)] animate-fade-in-up"
      aria-label={`单词精解 ${entry.word}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--bg-paper-soft)] px-4 py-3">
        <div className="flex items-center gap-2">
          <BookMarked className="h-4 w-4 text-[var(--amber)]" />
          <span className="text-xs font-bold tracking-wide text-[var(--ink)]">
            单词精解
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] transition-colors cursor-pointer"
          aria-label="关闭单词精解"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable content */}
      <div className="p-4 space-y-4 max-h-[calc(100vh-140px)] overflow-y-auto">
        {/* Word, POS, Pronunciation */}
        <div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3 className="font-editorial text-2xl font-semibold text-[var(--ink)] leading-tight">
              {entry.word}
            </h3>
            {entry.pos && (
              <span className="rounded-md bg-[var(--forest-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--forest)]">
                {entry.pos}
              </span>
            )}
          </div>

          <div className="mt-1.5 flex items-center gap-2 flex-wrap">
            {entry.phonetic && (
              <span className="text-xs font-mono text-[var(--ink-muted)]">
                {entry.phonetic}
              </span>
            )}
            {isSpeechSupported() && (
              <button
                type="button"
                onClick={() => speakEnglish(entry.word, 0.88)}
                className="inline-flex items-center gap-1 rounded-md bg-[var(--forest-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--forest)] hover:bg-[var(--forest)] hover:text-white transition-colors cursor-pointer"
              >
                <Volume2 className="h-3 w-3" />
                读音
              </button>
            )}
          </div>

          {entry.usedForm && entry.usedForm.toLowerCase() !== entry.word.toLowerCase() && (
            <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-[var(--amber-soft)] px-2 py-0.5 text-[11px] text-[#8f4212]">
              文中变形：<span className="font-semibold">{entry.usedForm}</span>
            </div>
          )}
        </div>

        {/* Meaning */}
        <div className="rounded-xl bg-[var(--bg-paper-soft)] border border-[var(--line)] px-3 py-2.5">
          <div className="text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
            释义
          </div>
          <div className="text-sm font-medium text-[var(--ink)] leading-snug">
            {entry.meaningZh || '暂无释义'}
          </div>
          {entry.tip && (
            <p className="mt-1.5 text-xs text-[var(--ink-soft)] border-t border-[var(--line)] pt-1.5 leading-relaxed">
              {entry.tip}
            </p>
          )}
        </div>

        {/* Collocations / Common Phrases */}
        <div>
          <div className="text-[11px] font-bold text-[var(--ink-soft)] mb-2">
            常用短语 / 搭配
          </div>
          {collocations.length > 0 ? (
            <ul className="space-y-1.5 m-0 p-0 list-none">
              {collocations.map((item, idx) => (
                <li
                  key={idx}
                  className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-xs"
                >
                  <div className="font-medium text-[var(--forest)] flex items-center justify-between gap-2">
                    <span>{item.en}</span>
                    {isSpeechSupported() && (
                      <button
                        type="button"
                        onClick={() => speakEnglish(item.en, 0.9)}
                        className="text-[var(--ink-muted)] hover:text-[var(--forest)] cursor-pointer shrink-0"
                        title="朗读短语"
                      >
                        <Volume2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  {item.zh && (
                    <div className="text-[var(--ink-muted)] mt-0.5">{item.zh}</div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[var(--ink-muted)] bg-[var(--bg-paper-soft)]/60 rounded-lg px-3 py-2">
              暂无短语搭配（重新生成课文后会自动补全）
            </p>
          )}
        </div>

        {/* Three Example Sentences */}
        <div>
          <div className="text-[11px] font-bold text-[var(--ink-soft)] mb-2">
            例句造句（3 句）
          </div>
          {examples.length > 0 ? (
            <ol className="space-y-2 m-0 p-0 list-none">
              {examples.map((ex, idx) => (
                <li
                  key={idx}
                  className="rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-xs space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-editorial text-[14px] leading-snug text-[var(--ink)] m-0">
                      <span className="font-sans text-[10px] font-mono text-[var(--ink-muted)] mr-1.5">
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
                    <p className="text-[11px] leading-snug text-[var(--ink-muted)] m-0 pl-4">
                      {ex.zh}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-[var(--ink-muted)] bg-[var(--bg-paper-soft)]/60 rounded-lg px-3 py-2">
              暂无造句（重新生成课文后会自动生成 3 句）
            </p>
          )}
        </div>

        {/* Star Action */}
        <button
          type="button"
          onClick={() => onToggleStar(entry)}
          className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            isStarred
              ? 'border-[var(--amber)] bg-[var(--amber-soft)] text-[#8f4212]'
              : 'border-[var(--line-strong)] bg-white text-[var(--ink-soft)] hover:bg-black/5'
          }`}
        >
          <Star
            className={`h-3.5 w-3.5 ${
              isStarred ? 'fill-[var(--amber)] text-[var(--amber)]' : ''
            }`}
          />
          {isStarred ? '已加入生词本' : '加入生词本'}
        </button>
      </div>
    </aside>
  )
}
