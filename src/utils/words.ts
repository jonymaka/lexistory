import type { WordEntry } from '../types'

/**
 * Parse raw student word/phrase input separated by commas, Chinese commas,
 * semicolons, tabs, or newlines. Preserves spaces inside phrases and
 * deduplicates case-insensitively while preserving order.
 */
export function parseWordInput(raw: string): string[] {
  const parts = raw
    .split(/[\n,，;；\t]+/g)
    .map((w) =>
      w
        .replace(/\s+/g, ' ')
        .replace(/^[^a-zA-Z0-9'-]+|[^a-zA-Z0-9'-]+$/g, '')
        .trim(),
    )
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
  /** 0-based index among non-whitespace tokens in this paragraph (matches Microsoft Edge timings) */
  wordIndex?: number
  entry?: WordEntry
}

export interface ReadingSegment {
  type: 'space' | 'word' | 'phrase'
  value?: string
  wordIndex?: number
  entry?: WordEntry
  tokens?: Array<{ type: 'space' | 'word'; value: string; wordIndex?: number }>
}

function normalizeTokenText(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/^[^\p{L}\p{N}'’-]+|[^\p{L}\p{N}'’-]+$/gu, '')
    .toLowerCase()
}

/**
 * Splits a paragraph into exact whitespace-separated word tokens aligned 1:1 with
 * Microsoft Edge word timestamp indices, while matching both single target words
 * AND multi-word target phrases (longest match first) as single clickable chips.
 */
export function tokenizeParagraphForReading(
  text: string,
  entries: WordEntry[],
): ReadingSegment[] {
  const parts = text.split(/(\s+)/)
  const rawTokens: Array<{ type: 'space' | 'word'; value: string; wordIndex?: number; norm?: string }> = []
  let nextWordIndex = 0

  for (const part of parts) {
    if (!part) continue
    if (/^\s+$/.test(part)) {
      rawTokens.push({ type: 'space', value: part })
      continue
    }
    rawTokens.push({
      type: 'word',
      value: part,
      wordIndex: nextWordIndex,
      norm: normalizeTokenText(part),
    })
    nextWordIndex += 1
  }

  // Build candidate list for both multi-word phrases and single words, sorted longest first
  const candidates: Array<{ words: string[]; entry: WordEntry }> = []
  const seenKeys = new Set<string>()

  for (const entry of entries) {
    const forms = [entry.usedForm, entry.word]
    for (const form of forms) {
      const cleaned = form?.trim()
      if (!cleaned) continue
      const words = cleaned
        .split(/\s+/)
        .map(normalizeTokenText)
        .filter(Boolean)
      if (!words.length) continue
      const key = words.join(' ')
      if (!seenKeys.has(key)) {
        seenKeys.add(key)
        candidates.push({ words, entry })
      }
    }
  }

  candidates.sort((a, b) => b.words.length - a.words.length)

  // Map word-only positions for fast multi-word phrase matching
  const wordTokenPositions: number[] = []
  for (let i = 0; i < rawTokens.length; i += 1) {
    if (rawTokens[i].type === 'word') wordTokenPositions.push(i)
  }

  const segments: ReadingSegment[] = []
  let wCursor = 0
  let rawCursor = 0

  while (rawCursor < rawTokens.length) {
    const tok = rawTokens[rawCursor]
    if (tok.type === 'space') {
      segments.push({ type: 'space', value: tok.value })
      rawCursor += 1
      continue
    }

    // Try matching the longest candidate starting at wCursor
    let matched: { words: string[]; entry: WordEntry } | null = null
    for (const cand of candidates) {
      if (wCursor + cand.words.length > wordTokenPositions.length) continue
      let ok = true
      for (let k = 0; k < cand.words.length; k += 1) {
        const pos = wordTokenPositions[wCursor + k]
        if (rawTokens[pos].norm !== cand.words[k]) {
          ok = false
          break
        }
      }
      if (ok) {
        matched = cand
        break
      }
    }

    if (matched && matched.words.length > 1) {
      const startRaw = wordTokenPositions[wCursor]
      const endRaw = wordTokenPositions[wCursor + matched.words.length - 1]
      const slice = rawTokens.slice(startRaw, endRaw + 1).map((t) => ({
        type: t.type,
        value: t.value,
        wordIndex: t.wordIndex,
      }))
      segments.push({
        type: 'phrase',
        entry: matched.entry,
        tokens: slice,
      })
      wCursor += matched.words.length
      rawCursor = endRaw + 1
      continue
    }

    segments.push({
      type: 'word',
      value: tok.value,
      wordIndex: tok.wordIndex,
      entry: matched?.entry,
    })
    wCursor += 1
    rawCursor += 1
  }

  return segments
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
