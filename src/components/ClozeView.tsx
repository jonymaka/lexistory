import { useMemo, useState } from 'react'
import { CheckCircle2, Eye, RotateCcw, Sparkles } from 'lucide-react'
import type { GeneratedLesson } from '../types'
import { shuffleArray, tokenizeParagraph } from '../utils/words'

interface ClozeViewProps {
  lesson: GeneratedLesson
}

interface BlankSlot {
  id: string
  answer: string
  baseWord: string
}

export function ClozeView({ lesson }: ClozeViewProps) {
  const [subMode, setSubMode] = useState<'bank' | 'type'>('bank')
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [activeBlankId, setActiveBlankId] = useState<string | null>(null)
  const [checked, setChecked] = useState(false)
  const [revealAnswers, setRevealAnswers] = useState(false)

  const { paragraphTokens, slots } = useMemo(() => {
    const collectedSlots: BlankSlot[] = []
    const tokensByPara = lesson.paragraphs.map((p, pIdx) => {
      const segs = tokenizeParagraph(p.en, lesson.wordEntries)
      return segs.map((seg, sIdx) => {
        if (seg.type === 'word' && seg.entry) {
          const id = `${pIdx}-${sIdx}`
          collectedSlots.push({
            id,
            answer: seg.value,
            baseWord: seg.entry.word,
          })
          return { ...seg, blankId: id }
        }
        return { ...seg, blankId: null as string | null }
      })
    })
    return { paragraphTokens: tokensByPara, slots: collectedSlots }
  }, [lesson])

  const wordBank = useMemo(() => {
    return shuffleArray(
      slots.map((s) => ({
        slotKey: s.id,
        label: s.answer,
      })),
    )
  }, [slots])

  const handleSelectBankWord = (word: string) => {
    const targetId =
      activeBlankId ?? slots.find((s) => !answers[s.id])?.id ?? null
    if (!targetId) return
    setAnswers((prev) => ({ ...prev, [targetId]: word }))
    setChecked(false)
    // Auto-advance to the next empty blank
    const nextEmpty = slots.find((s) => s.id !== targetId && !answers[s.id])
    setActiveBlankId(nextEmpty?.id ?? null)
  }

  const handleReset = () => {
    setAnswers({})
    setChecked(false)
    setRevealAnswers(false)
    setActiveBlankId(slots[0]?.id ?? null)
  }

  const correctCount = slots.filter(
    (s) => (answers[s.id] ?? '').trim().toLowerCase() === s.answer.toLowerCase(),
  ).length

  return (
    <div className="space-y-5">
      {/* Sub-mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--bg-paper-soft)] border border-[var(--line)] px-4 py-3 no-print">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSubMode('bank')
              setChecked(false)
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              subMode === 'bank'
                ? 'bg-[var(--forest)] text-white'
                : 'text-[var(--ink-soft)] hover:bg-black/5'
            }`}
          >
            选词填空
          </button>
          <button
            type="button"
            onClick={() => {
              setSubMode('type')
              setChecked(false)
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              subMode === 'type'
                ? 'bg-[var(--forest)] text-white'
                : 'text-[var(--ink-soft)] hover:bg-black/5'
            }`}
          >
            拼写默写
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
          <span>
            已填 {slots.filter((s) => answers[s.id]?.trim()).length} / {slots.length}
          </span>
        </div>
      </div>

      {/* Word Bank */}
      {subMode === 'bank' && (
        <div className="rounded-xl border border-dashed border-[var(--amber-border)] bg-[var(--amber-soft)]/50 p-3.5 no-print">
          <div className="text-[11px] font-semibold text-[#8f4212] mb-2">
            词库提示（点击词语填入当前空格）
          </div>
          <div className="flex flex-wrap gap-2">
            {wordBank.map((item, idx) => {
              const usedCount = Object.values(answers).filter(
                (v) => v.toLowerCase() === item.label.toLowerCase(),
              ).length
              const totalNeeded = wordBank.filter(
                (b) => b.label.toLowerCase() === item.label.toLowerCase(),
              ).length
              const exhausted = usedCount >= totalNeeded
              return (
                <button
                  key={`${item.slotKey}-${idx}`}
                  type="button"
                  onClick={() => handleSelectBankWord(item.label)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                    exhausted
                      ? 'border-[var(--line)] bg-white/40 text-[var(--ink-muted)] line-through'
                      : 'border-[var(--amber-border)] bg-white text-[var(--ink)] hover:border-[var(--amber)] hover:text-[#8f4212] shadow-xs'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Passage with blanks */}
      <div className="space-y-4 font-editorial text-[19px] leading-[2.05] text-[var(--ink)]">
        {paragraphTokens.map((segments, pIdx) => (
          <p key={pIdx} className="m-0">
            {segments.map((seg, sIdx) => {
              if (!seg.blankId) {
                return <span key={sIdx}>{seg.value}</span>
              }
              const value = answers[seg.blankId] ?? ''
              const isCorrect =
                value.trim().toLowerCase() === seg.value.toLowerCase()
              const isActive = activeBlankId === seg.blankId

              if (subMode === 'bank') {
                let styleClass =
                  'border-[var(--line-strong)] bg-white text-[var(--ink)]'
                if (checked && !revealAnswers) {
                  styleClass = isCorrect
                    ? 'border-[var(--forest)] bg-[var(--forest-soft)] text-[var(--forest)]'
                    : 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                } else if (isActive) {
                  styleClass =
                    'border-[var(--amber)] bg-[var(--amber-soft)] text-[#8f4212] ring-2 ring-[var(--amber)]/20'
                }

                return (
                  <span key={sIdx} className="inline-flex items-baseline mx-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveBlankId(seg.blankId!)
                        if (value) {
                          setAnswers((prev) => ({ ...prev, [seg.blankId!]: '' }))
                        }
                      }}
                      className={`inline-flex min-w-[78px] items-center justify-center rounded-md border-b-2 px-2 py-0.5 text-[16px] font-sans font-medium leading-tight transition-all cursor-pointer ${styleClass}`}
                      title="点击选中或清空"
                    >
                      {revealAnswers ? seg.value : value || '______'}
                    </button>
                  </span>
                )
              }

              // Typing mode
              let inputClass =
                'border-[var(--line-strong)] bg-white text-[var(--ink)] focus:border-[var(--amber)]'
              if (checked && !revealAnswers) {
                inputClass = isCorrect
                  ? 'border-[var(--forest)] bg-[var(--forest-soft)] text-[var(--forest)]'
                  : 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
              }

              return (
                <span key={sIdx} className="inline-flex items-baseline mx-1">
                  <input
                    type="text"
                    value={revealAnswers ? seg.value : value}
                    readOnly={revealAnswers}
                    onChange={(e) => {
                      setAnswers((prev) => ({
                        ...prev,
                        [seg.blankId!]: e.target.value,
                      }))
                      setChecked(false)
                    }}
                    style={{ width: `${Math.max(seg.value.length + 2, 7)}ch` }}
                    placeholder="?"
                    className={`rounded-md border-b-2 px-1.5 py-0 text-center font-sans text-[15px] font-medium outline-none transition-colors ${inputClass}`}
                  />
                </span>
              )
            })}
          </p>
        ))}
      </div>

      {/* Actions & Score */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--line)] no-print">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setRevealAnswers(false)
              setChecked(true)
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--forest)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--forest-hover)] transition-colors cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            核对答案
          </button>
          <button
            type="button"
            onClick={() => {
              setRevealAnswers((v) => !v)
              setChecked(true)
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line-strong)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--ink-soft)] hover:bg-black/5 transition-colors cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            {revealAnswers ? '隐藏答案' : '显示答案'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重置
          </button>
        </div>

        {checked && !revealAnswers && (
          <div
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              correctCount === slots.length
                ? 'bg-[var(--forest-soft)] text-[var(--forest)]'
                : 'bg-[var(--amber-soft)] text-[#8f4212]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            答对 {correctCount} / {slots.length}
            {correctCount === slots.length ? ' · 太棒了，全部掌握！' : ''}
          </div>
        )}
      </div>
    </div>
  )
}
