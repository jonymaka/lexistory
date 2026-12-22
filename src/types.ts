export type GradeStageId = 'primary-low' | 'primary-high' | 'middle' | 'high'

export type GenreId = 'story' | 'dialogue' | 'diary' | 'science' | 'humor'

export type LengthId = 'short' | 'medium' | 'long'

export type TransportMode = 'proxy' | 'direct'

export type TtsEngineId = 'browser' | 'microsoft' | 'google'

export type SpeechRate = 0.8 | 1.0 | 1.2

export type AudioPlaybackSource = 'microsoft' | 'google' | 'browser'

export interface AudioWordTiming {
  word: string
  index: number
  start: number
  end: number
}

export interface TtsConfig {
  engine: TtsEngineId
  voice: string
}

export interface TtsVoiceOption {
  id: string
  label: string
  accent: string
}

export interface LlmConfig {
  providerId: string
  baseUrl: string
  apiKey: string
  model: string
  temperature: number
  transport: TransportMode
}

export interface ApiPreset {
  id: string
  name: string
  baseUrl: string
  defaultModel: string
  needsKey: boolean
  hint: string
}

export interface GradeStage {
  id: GradeStageId
  label: string
  subLabel: string
  cefr: string
  constraints: string
}

export interface GenreOption {
  id: GenreId
  label: string
  enLabel: string
  promptHint: string
}

export interface LengthOption {
  id: LengthId
  label: string
  range: string
  minWords: number
  maxWords: number
}

export interface CollocationItem {
  en: string
  zh: string
}

export interface ExampleSentence {
  en: string
  zh: string
}

export interface WordEntry {
  word: string
  usedForm: string
  phonetic: string
  pos: string
  meaningZh: string
  tip?: string
  collocations?: CollocationItem[]
  examples?: ExampleSentence[]
}

export interface ParagraphItem {
  en: string
  zh: string
}

export interface GeneratedLesson {
  id: string
  createdAt: number
  title: string
  titleZh: string
  gradeStage: GradeStageId
  genre: GenreId
  length: LengthId
  topicHint?: string
  targetWords: string[]
  paragraphs: ParagraphItem[]
  wordEntries: WordEntry[]
  source: 'llm'
  modelUsed?: string
}

export interface StarredWord {
  word: string
  phonetic?: string
  meaningZh?: string
  pos?: string
  addedAt: number
}
