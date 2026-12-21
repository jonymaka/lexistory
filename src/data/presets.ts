import type {
  ApiPreset,
  GenreOption,
  GradeStage,
  LengthOption,
  TtsVoiceOption,
} from '../types'

export const API_PRESETS: ApiPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    needsKey: true,
    hint: '性价比高、英文和教学 JSON 输出稳定',
  },
  {
    id: 'qwen',
    name: '通义千问 DashScope',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    needsKey: true,
    hint: '阿里云百炼 OpenAI 兼容接口',
  },
  {
    id: 'siliconflow',
    name: '硅基流动 SiliconFlow',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    needsKey: true,
    hint: '聚合多种开源模型，国内直连快',
  },
  {
    id: 'moonshot',
    name: 'Kimi / Moonshot',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
    needsKey: true,
    hint: '月之暗面 OpenAI 兼容接口',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    needsKey: true,
    hint: '需要网络可访问 OpenAI API',
  },
  {
    id: 'ollama',
    name: 'Ollama 本地',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:7b',
    needsKey: false,
    hint: '本地运行模型，无需 API Key',
  },
  {
    id: 'custom',
    name: '自定义兼容接口',
    baseUrl: '',
    defaultModel: '',
    needsKey: true,
    hint: '支持任意 OpenAI /chat/completions 兼容服务',
  },
]

export const GRADE_STAGES: GradeStage[] = [
  {
    id: 'primary-low',
    label: '小学低段',
    subLabel: '1–2 年级',
    cefr: 'Pre-A1',
    constraints:
      'Use very short, simple sentences (5-9 words each). Use mainly simple present tense and present continuous. Outside the target words, use only the most basic high-frequency words (colors, family, numbers, simple verbs like go/see/like/play/have). Warm, concrete, vivid tone.',
  },
  {
    id: 'primary-high',
    label: '小学高段',
    subLabel: '3–6 年级',
    cefr: 'A1',
    constraints:
      'Use clear, friendly sentences (7-13 words each). Simple present, simple past, and going-to future are fine. Avoid abstract idioms and rare vocabulary outside the target words. Make the plot easy to visualize and memorable.',
  },
  {
    id: 'middle',
    label: '初中阶段',
    subLabel: '7–9 年级',
    cefr: 'A2–B1',
    constraints:
      'Use natural school-life English with moderate sentence variety (including simple conjunctions like because, when, although, so). Avoid overly academic words outside the target list. Make the text engaging and relatable to teenagers.',
  },
  {
    id: 'high',
    label: '高中阶段',
    subLabel: '10–12 年级',
    cefr: 'B1–B2',
    constraints:
      'Use fluent, natural English with varied sentence structures, clear paragraph transitions, and realistic context. Avoid obscure GRE-level words outside the target list. Keep the text thoughtful, concise, and useful for exam reading comprehension.',
  },
]

export const GENRES: GenreOption[] = [
  {
    id: 'story',
    label: '趣味小故事',
    enLabel: 'Story',
    promptHint: 'Write a cohesive mini-story with a clear beginning, a small twist or fun moment, and a warm ending.',
  },
  {
    id: 'dialogue',
    label: '生活对话',
    enLabel: 'Dialogue',
    promptHint: 'Write a natural everyday dialogue between 2 speakers (e.g. "Mia: ..." and "Leo: ..."), putting one speaker turn per paragraph.',
  },
  {
    id: 'diary',
    label: '学生日记',
    enLabel: 'Diary',
    promptHint: 'Write a first-person student diary entry starting with a simple date/weather line and ending with a reflection.',
  },
  {
    id: 'science',
    label: '科普小短文',
    enLabel: 'Science',
    promptHint: 'Write a curiosity-sparking popular science mini-passage with accurate, easy-to-understand facts.',
  },
  {
    id: 'humor',
    label: '幽默小段子',
    enLabel: 'Humor',
    promptHint: 'Write a lighthearted, clean, funny mini-story suitable for students with a playful punchline at the end.',
  },
]

export const LENGTHS: LengthOption[] = [
  { id: 'short', label: '短篇精读', range: '80–120 词', minWords: 80, maxWords: 120 },
  { id: 'medium', label: '标准课文', range: '120–180 词', minWords: 120, maxWords: 180 },
  { id: 'long', label: '进阶阅读', range: '180–260 词', minWords: 180, maxWords: 260 },
]

export const MICROSOFT_VOICES: TtsVoiceOption[] = [
  { id: 'en-US-AriaNeural', label: 'Aria（自然清晰，推荐）', accent: '美音女声' },
  { id: 'en-US-JennyNeural', label: 'Jenny（亲切温和，适合小学）', accent: '美音女声' },
  { id: 'en-US-GuyNeural', label: 'Guy（标准稳重）', accent: '美音男声' },
  { id: 'en-GB-SoniaNeural', label: 'Sonia（标准清晰）', accent: '英音女声' },
  { id: 'en-GB-RyanNeural', label: 'Ryan（自然地道）', accent: '英音男声' },
]

export const GOOGLE_VOICES: TtsVoiceOption[] = [
  { id: 'en-US', label: 'Google 美式英语', accent: 'en-US' },
  { id: 'en-GB', label: 'Google 英式英语', accent: 'en-GB' },
]
