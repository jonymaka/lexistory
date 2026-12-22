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
      className="w-full lg:w-[368px] xl:w-[388px] shrink-0 bg-white border border-[var(--line)] rounded-2xl shadow-lg overflow-hidden no-print lg:sticky lg:top-[68px] animate-slide-in-right"
      aria-label={`单词精解 ${entry.word}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[var(--line)] bg-[var(--bg-paper-soft)]/70 px-5 py-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h3 className="font-editorial text-[34px] font-bold text-[var(--ink)] leading-none">
              {entry.word}
            </h3>
            {entry.pos && (
              <span className="rounded-md bg-[var(--forest-soft)] px-2.5 py-0.5 text-sm font-semibold text-[var(--forest)]">
                {entry.pos}
              </span>
            )}
            {entry.usedForm && entry.usedForm.toLowerCase() !== entry.word.toLowerCase() && (
              <span className="text-[13px] text-[#923f0d]">
                变形：<strong className="font-semibold">{entry.usedForm}</strong>
              </span>
            )}
          </div>

          <div className="mt-1.5 flex items-center gap-2.5 flex-wrap">
            {entry.phonetic && (
              <span className="text-[15px] font-mono text-[var(--ink-soft)]">
                {entry.phonetic}
              </span>
            )}
            {isSpeechSupported() && (
              <button
                type="button"
                onClick={() => speakEnglish(entry.word, 0.88)}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--forest)] px-3 py-0.5 text-[13px] font-semibold text-white hover:bg-[var(--forest-hover)] transition-colors cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" />
                读音
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleStar(entry)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[13px] font-semibold transition-colors cursor-pointer ${
              isStarred
                ? 'border-[var(--amber)] bg-[var(--amber-soft)] text-[#923f0d]'
                : 'border-[var(--line)] bg-white text-[var(--ink-muted)] hover:text-[var(--amber)] hover:border-[var(--amber-border)]'
            }`}
            title={isStarred ? '从生词本移除' : '收藏到生词本'}
          >
            <Star
              className={`h-3.5 w-3.5 ${
                isStarred ? 'fill-[var(--amber)] text-[var(--amber)]' : ''
              }`}
            />
            {isStarred ? '已收' : '收藏'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] transition-colors cursor-pointer"
            aria-label="关闭单词精解"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Body — compact spacing with bold, prominent typography */}
      <div className="px-5 py-3.5 space-y-3.5 max-h-[calc(100vh-140px)] overflow-y-auto">
        {/* Meaning */}
        <div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-[13px] font-bold text-[var(--ink-muted)] shrink-0">释义</span>
            <span className="text-[20px] font-bold text-[var(--ink)] leading-snug">
              {entry.meaningZh || '暂无释义'}
            </span>
          </div>
          {entry.tip && (
            <p className="mt-1 text-[15px] text-[var(--ink-soft)] leading-snug m-0">
              {entry.tip}
            </p>
          )}
        </div>

        {/* Collocations — inline Chinese explanation after English phrase */}
        <div>
          <div className="text-[13px] font-bold text-[var(--ink-muted)] mb-1.5">
            常用短语 / 搭配
          </div>
          {collocations.length > 0 ? (
            <ul className="space-y-1.5 m-0 p-0 list-none">
              {collocations.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-paper-soft)]/85 px-3 py-1.5"
                >
                  <div className="min-w-0 leading-snug">
                    <span className="text-[17px] font-bold text-[var(--forest)]">
                      {item.en}
                    </span>
                    {item.zh && (
                      <span className="ml-2 text-[15px] text-[var(--ink-soft)]">
                        {item.zh}
                      </span>
                    )}
                  </div>
                  {isSpeechSupported() && (
                    <button
                      type="button"
                      onClick={() => speakEnglish(item.en, 0.9)}
                      className="text-[var(--ink-muted)] hover:text-[var(--forest)] cursor-pointer shrink-0"
                      title="朗读短语"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[15px] text-[var(--ink-muted)] m-0">暂无短语搭配</p>
          )}
        </div>

        {/* Example Sentences */}
        <div>
          <div className="text-[13px] font-bold text-[var(--ink-muted)] mb-1.5">
            例句造句
          </div>
          {examples.length > 0 ? (
            <ol className="space-y-2 m-0 p-0 list-none">
              {examples.map((ex, idx) => (
                <li
                  key={idx}
                  className="rounded-lg border border-[var(--line)] bg-white px-3.5 py-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-editorial text-[18.5px] font-medium leading-snug text-[var(--ink)] m-0">
                      <span className="font-sans text-[13px] font-mono text-[var(--ink-muted)] mr-1.5">
                        {idx + 1}.
                      </span>
                      {ex.en}
                    </p>
                    {isSpeechSupported() && (
                      <button
                        type="button"
                        onClick={() => speakEnglish(ex.en, 0.92)}
                        className="text-[var(--ink-muted)] hover:text-[var(--forest)] cursor-pointer shrink-0 mt-1"
                        title="朗读例句"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {ex.zh && (
                    <p className="mt-0.5 text-[15px] leading-snug text-[var(--ink-muted)] m-0 pl-4">
                      {ex.zh}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[15px] text-[var(--ink-muted)] m-0">暂无造句</p>
          )}
        </div>
      </div>
    </aside>
  )
}
