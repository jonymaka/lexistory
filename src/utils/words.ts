import type { WordEntry } from '../types'

/**
 * Parse raw student word input separated by spaces, commas, Chinese commas,
 * semicolons, or newlines. Deduplicates case-insensitively while preserving order.
 */
export function parseWordInput(raw: string): string[] {
  const parts = raw
    .split(/[\n,，;；\t]+|\s{2,}/g)
    .flatMap((chunk) => chunk.trim().split(/\s+/))
    .map((w) => w.replace(/^[^a-zA-Z0-9'-]+|[^a-zA-Z0-9'-]+$/g, '').trim())
    .filter((w) => w.length > 0 && /[a-zA-Z]/.test(w))

  const seen = new Set<string>()
  const result: string[] = []
  for (const word of parts) {
    const key = word.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      result.push(word)
    }
  }
  return result
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export interface TextSegment {
  type: 'text' | 'word'
  value: string
  entry?: WordEntry
}

/**
 * Split an English paragraph into normal text and matched target-word tokens.
 * Matches both `usedForm` returned by the LLM and the original `word` (plus simple inflections).
 */
export function tokenizeParagraph(text: string, entries: WordEntry[]): TextSegment[] {
  if (!entries.length) {
    return [{ type: 'text', value: text }]
  }

  const formToEntry = new Map<string, WordEntry>()
  const forms: string[] = []

  for (const entry of entries) {
    const candidates = new Set<string>()
    if (entry.usedForm?.trim()) candidates.add(entry.usedForm.trim())
    if (entry.word?.trim()) candidates.add(entry.word.trim())

    for (const candidate of candidates) {
      const lower = candidate.toLowerCase()
      if (!formToEntry.has(lower)) {
        formToEntry.set(lower, entry)
        forms.push(candidate)
      }
    }
  }

  // Match longer forms first so phrases or longer inflections win.
  forms.sort((a, b) => b.length - a.length)

  if (!forms.length) return [{ type: 'text', value: text }]

  const pattern = new RegExp(`\\b(${forms.map(escapeRegExp).join('|')})\\b`, 'gi')
  const segments: TextSegment[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, match.index) })
    }
    const matchedText = match[0]
    const entry = formToEntry.get(matchedText.toLowerCase())
    segments.push({ type: 'word', value: matchedText, entry })
    lastIndex = pattern.lastIndex
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) })
  }

  return segments
}

export interface ReadingWordToken {
  type: 'space' | 'word'
  value: string
  /** 0-based index among non-whitespace tokens in this paragraph (matches Kokoro / Edge timings) */
  wordIndex?: number
  entry?: WordEntry
}

/**
 * Splits a paragraph into exact whitespace-separated word tokens aligned 1:1 with
 * Kokoro / Microsoft Edge word timestamp indices, while annotating tokens that
 * match target `WordEntry` items.
 */
export function tokenizeParagraphForReading(
  text: string,
  entries: WordEntry[],
): ReadingWordToken[] {
  const formToEntry = new Map<string, WordEntry>()
  for (const entry of entries) {
    if (entry.usedForm?.trim()) {
      formToEntry.set(entry.usedForm.trim().toLowerCase(), entry)
    }
    if (entry.word?.trim()) {
      formToEntry.set(entry.word.trim().toLowerCase(), entry)
    }
  }

  const tokens: ReadingWordToken[] = []
  const parts = text.split(/(\s+)/)
  let wordIndex = 0

  for (const part of parts) {
    if (!part) continue
    if (/^\s+$/.test(part)) {
      tokens.push({ type: 'space', value: part })
      continue
    }
    const normalized = part
      .normalize('NFKC')
      .replace(/^[^\p{L}\p{N}'’-]+|[^\p{L}\p{N}'’-]+$/gu, '')
      .toLowerCase()
    const entry = normalized ? formToEntry.get(normalized) : undefined
    tokens.push({
      type: 'word',
      value: part,
      wordIndex,
      entry,
    })
    wordIndex += 1
  }

  return tokens
}

export function countEnglishWords(paragraphs: { en: string }[]): number {
  return paragraphs
    .map((p) => p.en)
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter((w) => /[a-zA-Z]/.test(w)).length
}

export function checkWordCoverage(
  targetWords: string[],
  paragraphs: { en: string }[],
  wordEntries: WordEntry[],
): { covered: string[]; missing: string[] } {
  const fullText = paragraphs.map((p) => p.en).join(' ').toLowerCase()
  const entryMap = new Map(wordEntries.map((e) => [e.word.toLowerCase(), e]))

  const covered: string[] = []
  const missing: string[] = []

  for (const target of targetWords) {
    const key = target.toLowerCase()
    const entry = entryMap.get(key)
    const candidates = [key]
    if (entry?.usedForm) candidates.push(entry.usedForm.toLowerCase())

    const found = candidates.some((candidate) => {
      const re = new RegExp(`\\b${escapeRegExp(candidate)}\\b`, 'i')
      return re.test(fullText)
    })

    if (found) {
      covered.push(target)
    } else {
      missing.push(target)
    }
  }

  return { covered, missing }
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}
