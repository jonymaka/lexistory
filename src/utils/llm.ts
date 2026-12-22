import type {
  CollocationItem,
  ExampleSentence,
  GeneratedLesson,
  GenreId,
  GradeStageId,
  LengthId,
  LlmConfig,
  ParagraphItem,
  WordEntry,
} from '../types'
import { GENRES, GRADE_STAGES, LENGTHS } from '../data/presets'

export const DEFAULT_LLM_CONFIG: LlmConfig = {
  providerId: 'custom',
  baseUrl: '',
  apiKey: '',
  model: '',
  temperature: 0.7,
  transport: 'proxy',
}

interface GenerateLessonParams {
  config: LlmConfig
  words: string[]
  gradeStage: GradeStageId
  genre: GenreId
  length: LengthId
  topicHint?: string
}

function buildSystemPrompt(): string {
  return `You are an experienced ESL/EFL textbook writer and English teacher for Chinese students.
Your job is to weave a list of target English words AND phrases (fixed collocations, e.g. "in front of", "look forward to") into a SHORT, NATURAL, MEMORABLE English lesson text tailored strictly to the student's grade level.

Rules:
1. You MUST include EVERY target word AND EVERY multi-word phrase naturally inside the English paragraphs. For multi-word phrases, keep all words of the phrase together in the exact same order (only conjugate a main verb if grammatically required, and record the exact phrase used in "usedForm"). For single words, you may use natural grammatical inflections such as plural or past tense if needed.
2. Keep background vocabulary strictly within or below the target grade level so students can understand the text smoothly.
3. Make the text lively, logical, and genuinely enjoyable to read—never write forced, nonsensical sentences just to cram words in.
4. Provide accurate, natural Chinese translations for each paragraph and for the title.
5. For each target word or phrase, provide:
   - IPA phonetic notation ("phonetic", or leave empty for long phrases if unnecessary)
   - part of speech ("pos", use "phr." for multi-word phrases)
   - its meaning in THIS context in concise Chinese ("meaningZh")
   - 2 to 3 common phrases or collocations ("collocations"), each with "en" and "zh"
   - EXACTLY 3 simple, natural example sentences matching the student's grade level ("examples"), each with "en" and "zh"
6. Output STRICTLY valid JSON only. No markdown fences, no extra commentary.`
}

function buildUserPrompt({
  words,
  gradeStage,
  genre,
  length,
  topicHint,
}: Omit<GenerateLessonParams, 'config'>): string {
  const stage = GRADE_STAGES.find((s) => s.id === gradeStage) ?? GRADE_STAGES[1]
  const genreInfo = GENRES.find((g) => g.id === genre) ?? GENRES[0]
  const lenInfo = LENGTHS.find((l) => l.id === length) ?? LENGTHS[1]

  return `Create an English learning passage with the following settings:
- Student Stage: ${stage.label} (${stage.subLabel}, CEFR ${stage.cefr})
- Language & Difficulty Constraints: ${stage.constraints}
- Genre: ${genreInfo.enLabel} (${genreInfo.label}) — ${genreInfo.promptHint}
- Target Length: ${lenInfo.minWords}-${lenInfo.maxWords} English words total across 2 to 4 short paragraphs.
${topicHint?.trim() ? `- Preferred Topic / Scene: ${topicHint.trim()}` : '- Topic: Choose a vivid, student-friendly everyday topic.'}
- Target Words & Phrases (EVERY single item below MUST appear intact in the passage and have a matching entry in "wordEntries"): ${words.map((w) => (w.includes(' ') ? `"${w}"` : w)).join(', ')}

Return a single JSON object matching this exact schema:
{
  "title": "Short catchy English title",
  "titleZh": "中文标题",
  "paragraphs": [
    { "en": "English paragraph text...", "zh": "对应的自然中文翻译..." }
  ],
  "wordEntries": [
    {
      "word": "original target word exactly as given",
      "usedForm": "exact form as it appears in the English text",
      "phonetic": "/IPA/",
      "pos": "n. / v. / adj. / adv. / prep. / conj.",
      "meaningZh": "本句语境下的简明中文释义",
      "collocations": [
        { "en": "common phrase 1", "zh": "常用短语/搭配中文意思" },
        { "en": "common phrase 2", "zh": "常用短语/搭配中文意思" }
      ],
      "examples": [
        { "en": "Example sentence 1 matching student level.", "zh": "例句1中文翻译" },
        { "en": "Example sentence 2 matching student level.", "zh": "例句2中文翻译" },
        { "en": "Example sentence 3 matching student level.", "zh": "例句3中文翻译" }
      ]
    }
  ]
}`
}

async function callChatCompletion(
  config: LlmConfig,
  payload: Record<string, unknown>,
): Promise<{ content: string; model?: string; latencyMs: number }> {
  const baseUrl = config.baseUrl.trim().replace(/\/+$/, '')
  if (!baseUrl) {
    throw new Error('请先在右上角「API 配置」中填写 Base URL')
  }
  if (!config.model.trim()) {
    throw new Error('请先在右上角「API 配置」中填写模型名称（Model）')
  }

  const start = performance.now()
  let response: Response

  if (config.transport === 'proxy') {
    response = await fetch('/api/llm-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        baseUrl,
        apiKey: config.apiKey,
        payload,
      }),
    })
  } else {
    const endpoint = baseUrl.endsWith('/chat/completions')
      ? baseUrl
      : `${baseUrl}/chat/completions`
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }
    if (config.apiKey.trim()) {
      headers['Authorization'] = `Bearer ${config.apiKey.trim()}`
    }
    response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    })
  }

  const latencyMs = Math.round(performance.now() - start)
  const text = await response.text()

  let data: Record<string, unknown> = {}
  try {
    data = JSON.parse(text) as Record<string, unknown>
  } catch {
    if (!response.ok) {
      throw new Error(`接口请求失败 (${response.status}): ${text.slice(0, 200)}`)
    }
    throw new Error('接口返回的不是有效的 JSON 响应')
  }

  if (!response.ok) {
    const errObj = data.error as { message?: string } | string | undefined
    const message =
      typeof errObj === 'string'
        ? errObj
        : errObj?.message || `HTTP ${response.status}`
    throw new Error(`API 错误：${message}`)
  }

  const choices = data.choices as
    | Array<{ message?: { content?: string } }>
    | undefined
  const content = choices?.[0]?.message?.content
  if (!content || typeof content !== 'string') {
    throw new Error('模型未返回有效文本内容，请检查模型名称或 API 配额')
  }

  return {
    content,
    model: typeof data.model === 'string' ? data.model : config.model,
    latencyMs,
  }
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  try {
    return JSON.parse(cleaned) as Record<string, unknown>
  } catch {
    const firstBrace = cleaned.indexOf('{')
    const lastBrace = cleaned.lastIndexOf('}')
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const slice = cleaned.slice(firstBrace, lastBrace + 1)
      return JSON.parse(slice) as Record<string, unknown>
    }
    throw new Error('模型返回的内容无法解析为 JSON，请重试或切换更稳定的模型')
  }
}

export async function fetchAvailableModels(config: LlmConfig): Promise<string[]> {
  const baseUrl = config.baseUrl.trim().replace(/\/+$/, '')
  if (!baseUrl) {
    throw new Error('请先填写 Base URL，再获取模型列表')
  }

  let response: Response
  if (config.transport === 'proxy') {
    response = await fetch('/api/llm-models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        baseUrl,
        apiKey: config.apiKey,
      }),
    })
  } else {
    const normalized = baseUrl.endsWith('/chat/completions')
      ? baseUrl.slice(0, -'/chat/completions'.length)
      : baseUrl
    const endpoint = normalized.endsWith('/models') ? normalized : `${normalized}/models`
    const headers: Record<string, string> = {}
    if (config.apiKey.trim()) {
      headers['Authorization'] = `Bearer ${config.apiKey.trim()}`
    }
    response = await fetch(endpoint, { method: 'GET', headers })
  }

  const text = await response.text()
  let data: Record<string, unknown> = {}
  try {
    data = JSON.parse(text) as Record<string, unknown>
  } catch {
    if (!response.ok) {
      throw new Error(`获取模型失败 (${response.status}): ${text.slice(0, 160)}`)
    }
    throw new Error('接口返回的模型列表不是有效的 JSON')
  }

  if (!response.ok) {
    const errObj = data.error as { message?: string } | string | undefined
    const message =
      typeof errObj === 'string'
        ? errObj
        : errObj?.message || `HTTP ${response.status}`
    throw new Error(`获取模型失败：${message}`)
  }

  const list = Array.isArray(data.data)
    ? data.data
    : Array.isArray(data.models)
      ? data.models
      : []

  const ids = list
    .map((item) => {
      if (typeof item === 'string') return item.trim()
      if (item && typeof item === 'object') {
        const obj = item as { id?: unknown; name?: unknown }
        if (typeof obj.id === 'string') return obj.id.trim()
        if (typeof obj.name === 'string') return obj.name.trim()
      }
      return ''
    })
    .filter(Boolean)

  const unique = Array.from(new Set(ids)).sort((a, b) => a.localeCompare(b))
  if (!unique.length) {
    throw new Error('接口未返回任何可用模型，请检查地址或权限')
  }
  return unique
}

export async function testLlmConnection(
  config: LlmConfig,
): Promise<{ ok: boolean; latencyMs: number; model: string; preview: string }> {
  const payload = {
    model: config.model.trim(),
    temperature: 0,
    max_tokens: 24,
    messages: [
      { role: 'user', content: 'Reply with exact word: OK' },
    ],
  }
  const result = await callChatCompletion(config, payload)
  return {
    ok: true,
    latencyMs: result.latencyMs,
    model: result.model || config.model,
    preview: result.content.trim().slice(0, 40),
  }
}

export async function generateLessonWithLlm(
  params: GenerateLessonParams,
): Promise<GeneratedLesson> {
  const payload = {
    model: params.config.model.trim(),
    temperature: params.config.temperature,
    messages: [
      { role: 'system', content: buildSystemPrompt() },
      { role: 'user', content: buildUserPrompt(params) },
    ],
  }

  const result = await callChatCompletion(params.config, payload)
  const parsed = extractJsonObject(result.content)

  const title = typeof parsed.title === 'string' && parsed.title.trim()
    ? parsed.title.trim()
    : 'Untitled Reading'
  const titleZh = typeof parsed.titleZh === 'string' ? parsed.titleZh.trim() : ''

  const rawParagraphs = Array.isArray(parsed.paragraphs) ? parsed.paragraphs : []
  const paragraphs: ParagraphItem[] = rawParagraphs
    .map((item) => {
      if (typeof item === 'string') return { en: item.trim(), zh: '' }
      const obj = item as Record<string, unknown>
      return {
        en: typeof obj.en === 'string' ? obj.en.trim() : '',
        zh: typeof obj.zh === 'string' ? obj.zh.trim() : '',
      }
    })
    .filter((p) => p.en.length > 0)

  if (!paragraphs.length) {
    throw new Error('模型未生成有效正文段落，请重试')
  }

  const rawEntries = Array.isArray(parsed.wordEntries) ? parsed.wordEntries : []
  const wordEntries: WordEntry[] = rawEntries
    .map((item) => {
      const obj = item as Record<string, unknown>
      const word = typeof obj.word === 'string' ? obj.word.trim() : ''
      const rawCollocations = Array.isArray(obj.collocations) ? obj.collocations : []
      const collocations: CollocationItem[] = rawCollocations
        .map((c) => {
          if (typeof c === 'string') return { en: c.trim(), zh: '' }
          const cObj = c as Record<string, unknown>
          return {
            en: typeof cObj.en === 'string' ? cObj.en.trim() : '',
            zh: typeof cObj.zh === 'string' ? cObj.zh.trim() : '',
          }
        })
        .filter((c) => c.en.length > 0)

      const rawExamples = Array.isArray(obj.examples) ? obj.examples : []
      const examples: ExampleSentence[] = rawExamples
        .map((ex) => {
          if (typeof ex === 'string') return { en: ex.trim(), zh: '' }
          const exObj = ex as Record<string, unknown>
          return {
            en: typeof exObj.en === 'string' ? exObj.en.trim() : '',
            zh: typeof exObj.zh === 'string' ? exObj.zh.trim() : '',
          }
        })
        .filter((ex) => ex.en.length > 0)
        .slice(0, 3)

      return {
        word,
        usedForm:
          typeof obj.usedForm === 'string' && obj.usedForm.trim()
            ? obj.usedForm.trim()
            : word,
        phonetic: typeof obj.phonetic === 'string' ? obj.phonetic.trim() : '',
        pos: typeof obj.pos === 'string' ? obj.pos.trim() : '',
        meaningZh: typeof obj.meaningZh === 'string' ? obj.meaningZh.trim() : '',
        tip: typeof obj.tip === 'string' && obj.tip.trim() ? obj.tip.trim() : undefined,
        collocations,
        examples,
      }
    })
    .filter((entry) => entry.word.length > 0)

  // Ensure every target word has an entry object for UI rendering & coverage check.
  const entryKeys = new Set(wordEntries.map((e) => e.word.toLowerCase()))
  for (const w of params.words) {
    if (!entryKeys.has(w.toLowerCase())) {
      wordEntries.push({
        word: w,
        usedForm: w,
        phonetic: '',
        pos: '',
        meaningZh: '（点击查看原文语境）',
      })
    }
  }

  return {
    id: `lesson-${Date.now()}`,
    createdAt: Date.now(),
    title,
    titleZh,
    gradeStage: params.gradeStage,
    genre: params.genre,
    length: params.length,
    topicHint: params.topicHint?.trim() || undefined,
    targetWords: params.words,
    paragraphs,
    wordEntries,
    source: 'llm',
    modelUsed: result.model || params.config.model,
  }
}
