# 词境成文 · LexiStory

面向学生群体的**英文单词情景短文生成器**。用户输入一组正在学习的英文单词，系统会结合所选学段（CEFR 难度约束）、课文体裁和篇幅长度，调用通用大模型 API 生成一篇短小、自然、可理解的情景课文，并配套提供高亮查词、语音朗读、挖空自测、阅读理解小测、生词本复现与 A4 打印学习单。

> **当前版本**：`v1.0.0`（英文版 MVP）  
> **技术定位**：纯前端 React 单页应用 + Vite 开发服务器轻量 API 代理 + 通用 OpenAI 兼容接口接入

---

## 一、核心功能

### 1. 通用大模型 API 接入
- 支持任意兼容 OpenAI `/chat/completions` 规范的大模型接口。
- 内置快捷预设：**DeepSeek、通义千问 DashScope、硅基流动 SiliconFlow、Kimi / Moonshot、OpenAI、Ollama 本地、自定义兼容接口**。
- 支持自定义 `Base URL`、`API Key`、`Model` 与 `Temperature`（创意度）。
- 支持**测试连接**，实时返回模型名与响应耗时（ms）。
- 支持**本地代理 / 浏览器直连**双通道切换，本地开发默认走 Vite 代理绕过 CORS 跨域限制。

### 2. 学情约束与输入解析
- 词表输入支持空格、中英文逗号、分号、换行自动分隔与大小写去重。
- 词数超过 12 个时主动提醒“建议分批生成”，保证短文情节自然不生硬。
- 4 档学段预设（直接注入 Prompt 约束句长、时态与背景词难度）：
  - 小学低段（1–2 年级 · Pre-A1）
  - 小学高段（3–6 年级 · A1）
  - 初中阶段（7–9 年级 · A2–B1）
  - 高中阶段（10–12 年级 · B1–B2）
- 5 种课文体裁：趣味小故事、生活对话、学生日记、科普小短文、幽默小段子。
- 3 档篇幅控制：短篇精读（80–120 词）、标准课文（120–180 词）、进阶阅读（180–260 词）。
- 支持填写可选主题提示（如 `A rainy Saturday at home`），内置 4 组学段示例词表与 1 篇完整示范课文，**未配置 API Key 也可直接体验**。

### 3. 阅读、识记与练习闭环
- **目标词覆盖检测**：自动校验目标词（含文中词形变化）是否全部出现在正文中，遗漏时给出提示并支持一键重试。
- **交互式精读**：高亮文中目标词，点击弹出词卡（音标、词性、文中变形、语境释义、用法提示）；支持中文译文显隐切换。
- **语音朗读（TTS）**：基于浏览器原生 Web Speech API，支持全文朗读/停止、单词发音及 `0.75x / 0.95x / 1.15x` 语速切换。
- **挖空自测模式**：支持「选词填空（词库点选）」与「拼写默写（手动输入）」两种模式，可核对得分、查看答案、一键重置。
- **专注阅读模式**：可一键收起左侧出题与词表栏，将课文居中至舒适阅读行宽（约 `68ch`），减少学习干扰。
- **历史记录与生词本**：保存在浏览器 `localStorage` 中，支持将收藏的生词一键带回输入框滚动复习。
- **A4 打印学习单**：基于 `@media print` 自动隐藏交互控件，附加姓名/班级/日期栏，输出清爽的纸质阅读 + 词汇表排版。

---

## 二、技术栈

| 类别 | 选型 | 说明 |
| --- | --- | --- |
| 前端框架 | React 18 + TypeScript | 组件化开发，强类型约束 JSON 协议与状态 |
| 构建工具 | Vite 6 | 毫秒级热更新，内置 `configureServer` 中间件做 API 代理 |
| 样式方案 | Tailwind CSS v4 + CSS 变量 | 纸张/绘本练习册视觉风格，内置 `@media print` 打印样式 |
| 图标库 | Lucide React | 简洁线性图标 |
| 语音朗读 | Web Speech API (`SpeechSynthesis`) | 零成本、无需后端，自动偏好英语语音 |
| 数据存储 | `localStorage` | 免登录即开即用，保存 API 配置、历史短文、生词本 |

---

## 三、项目结构

```text
word to artical/
├── index.html                        # 入口 HTML，加载 Newsreader / Plus Jakarta Sans 字体
├── package.json                      # 项目依赖与脚本（dev / build / preview）
├── tsconfig.json                     # TypeScript 根配置
├── tsconfig.app.json                 # 应用源码 TS 编译选项
├── tsconfig.node.json                # Vite 配置 TS 编译选项
├── vite.config.ts                    # Vite 配置 + `/api/llm-proxy` 本地转发中间件
├── README.md                         # 项目技术文档与迭代记录（本文件）
└── src/
    ├── main.tsx                      # React 挂载入口
    ├── index.css                     # 主题变量、背景纹理、高亮词样式、打印样式
    ├── vite-env.d.ts                 # Vite 客户端类型声明
    ├── types.ts                      # 核心数据类型（LLM 配置、学段、体裁、课文、生词）
    ├── App.tsx                       # 主界面布局、状态管理与学习流程编排
    ├── data/
    │   └── presets.ts                # API 预设、学段约束、体裁/篇幅配置、示例词表与示范课文
    ├── utils/
    │   ├── llm.ts                    # Prompt 构建、OpenAI 兼容请求、JSON 提取修复与连接测试
    │   ├── words.ts                  # 词表解析、正文分词高亮、覆盖率检测、数组洗牌
    │   └── tts.ts                    # 浏览器 SpeechSynthesis 朗读封装
    └── components/
        ├── SettingsModal.tsx         # 通用大模型 API 配置弹窗与连接测试
        ├── WordCardPanel.tsx         # 右侧固定单词精解栏（词性/读音/释义/短语搭配/3个造句）
        ├── ClozeView.tsx             # 挖空自测视图（选词填空 / 拼写默写）
        └── HistoryDrawer.tsx         # 历史短文与生词本侧边抽屉
```

---

## 四、核心技术设计说明

### 1. 本地 CORS 代理（`/api/llm-proxy`）
在 [vite.config.ts](vite.config.ts) 中注册了 `llmProxyPlugin()`：
- 仅监听 `POST /api/llm-proxy`，接收 `{ baseUrl, apiKey, payload }`。
- 校验目标地址为 `http://` 或 `https://`，规范化拼接 `/chat/completions`。
- 由 Node.js 端发起 `fetch` 请求并将上游状态码和响应体透传给前端，彻底避免本地调试时常见的大模型跨域（CORS）问题。
- 若未来部署为纯静态托管站点（无 Node 代理层），可在「API 配置」弹窗中切换为**浏览器直连**模式。

### 2. 学情分层 Prompt 与结构化 JSON 输出
在 [src/utils/llm.ts](src/utils/llm.ts) 中：
- **System Prompt** 限定角色为面向中国学生的 ESL/EFL 教材编写者，要求：
  - 目标词必须全部自然出现（允许合理的词形变化，并把实际形态写入 `usedForm`）。
  - 背景词难度严格不超过所选学段。
  - 严格输出纯 JSON，不包裹额外说明。
- **容错解析**：`extractJsonObject()` 会自动剥离可能出现的 Markdown 代码围栏（```` ```json ````），并在必要时按最外层 `{ ... }` 提取 JSON，提升不同开源/商用模型的兼容性。
- **补齐兜底**：对返回 JSON 中缺失元信息的目标词，自动补齐基础 `WordEntry`，避免前端高亮与覆盖率检测出错。

返回的数据结构契约（对应 `GeneratedLesson` 核心字段）：
```json
{
  "title": "Short catchy English title",
  "titleZh": "中文标题",
  "paragraphs": [
    { "en": "English paragraph...", "zh": "中文翻译..." }
  ],
  "wordEntries": [
    {
      "word": "original target word",
      "usedForm": "exact form in text",
      "phonetic": "/IPA/",
      "pos": "adj.",
      "meaningZh": "语境释义",
      "tip": "简短用法提示（可选）"
    }
  ],
  "quiz": [
    {
      "question": "Comprehension question",
      "options": ["A", "B", "C"],
      "answerIndex": 1,
      "explanationZh": "中文解析"
    }
  ]
}
```

### 3. 词形匹配与高亮分词
[src/utils/words.ts](src/utils/words.ts) 中的 `tokenizeParagraph()`：
- 同时索引每个目标词的 `word` 与 `usedForm`，按长度降序构造词边界正则 `\b(...)\b`。
- 既保证在精读模式下可精确高亮并点击弹出词卡，也直接复用为挖空自测模式（`ClozeView`）的挖空位置切分，确保两者逻辑完全一致。

### 4. 安全与隐私
- 所有配置（含 `API Key`）仅写入当前浏览器 `localStorage`（键名：`lexistory_llm_config_v1`、`lexistory_history_v1`、`lexistory_starred_v1`）。
- 仓库不包含任何硬编码密钥；本地代理仅转发用户在前端主动发起的请求，不落盘、不记录。
- **生产部署提醒**：若后续面向多学生公网部署，切勿让终端用户自行在前端暴露共享密钥，应改由独立后端/云函数托管环境变量密钥并增加鉴权与限流。

---

## 五、本地运行与构建

环境要求：Node.js 18+（本项目构建环境：`v24.19.0` / npm `11.17.0`）

```bash
# 1. 安装依赖
npm install

# 2. 启动开发服务器（含 /api/llm-proxy 代理）
npm run dev

# 3. 类型检查与生产构建
npm run build

# 4. 预览生产构建产物
npm run preview
```

默认开发地址：`http://localhost:5173/`

---

## 六、迭代过程记录（Iteration Log）

### V0.1 · 需求梳理与方案设计（2026-12-21）
- 明确产品核心痛点：单纯让大模型“串词成文”容易出现情节生硬、超纲词过多、读完即忘的问题。
- 确立产品方向：围绕「**学情约束 + 交互识记 + 闭环练习**」设计，并采用**结构化 JSON 输出**支撑高亮、挖空与覆盖率校验。
- 确认首期策略：**先面向英文单词场景落地 MVP**，并支持**通用大模型 API 接入**。

### V0.2 · 工程初始化与问题排查（2026-12-21）
- **遇到的问题**：最初使用 `npm create vite@latest` 初始化时，后台任务停留在交互式 `Package name` 提示上导致长时间无输出。
- **解决方法**：终止阻塞任务，改为直接写入 `package.json`、`tsconfig*.json`、`vite.config.ts`、`index.html` 后执行 `npm install`，消除交互阻塞并在 15 秒内完成全部依赖安装。

### V1.0 · 英文版 MVP 落地与验证（2026-12-21）
- 完成视觉定调：暖米白纸张底色（`#FCF9F2` / `#F3EDE2`）+ 墨绿主色（`#245446`）+ 暖琥珀高亮色（`#C96A2B`），正文采用衬线体 `Newsreader` 营造分级读物/练习册质感。
- 实现全部 MVP 模块：
  - 通用 OpenAI 兼容 API 配置与连接测试（`SettingsModal.tsx`、`utils/llm.ts`）
  - 本地 CORS 代理中间件（`vite.config.ts`）
  - 词表解析、学段/体裁/篇幅配置与示例数据（`data/presets.ts`、`utils/words.ts`）
  - 精读高亮、悬浮词卡、TTS 朗读与语速切换（`WordCardModal.tsx`、`utils/tts.ts`）
  - 挖空自测（选词填空 / 拼写默写）与阅读理解小测（`ClozeView.tsx`、`QuizSection.tsx`）
  - 历史记录、生词本滚动复习与 A4 打印学习单（`HistoryDrawer.tsx`、`index.css`）
- **构建修复与验证**：初次 `npm run build` 报 `src/main.tsx` 缺少 `./index.css` 类型声明（TS2307）；新增 [src/vite-env.d.ts](src/vite-env.d.ts) 后重新构建通过（`tsc -b && vite build`，耗时 591ms，产物约 `216 kB` / gzip `66.7 kB`），开发服务器在 `http://localhost:5173/` 正常启动。

### V1.1 · 移除阅读理解小测与学生向布局规范化（2026-12-21）
- 删除 `QuizSection.tsx` 及 `types.ts`、`presets.ts`、`llm.ts` 中的 `quiz` 字段与生成指令，缩短生成耗时并让页面更聚焦于「识记—语境—默写」。
- 优化整体页面布局，使其更符合学生阅读习惯：
  - 左侧出题栏支持一键**收起/展开（专注阅读模式）**，固定为舒适的 `332px` 宽度，避免在笔记本屏幕上挤压正文。
  - 收起后阅读纸张自动居中，正文限定在约 `68ch` 最佳阅读行宽，并增加段落编号（`01 / 02 / 03`）方便师生定位。
  - 统一顶部工具栏控件高度（`h-9`）、卡片圆角与间距规范，将词汇表中的发音与收藏按钮规整对齐。

### V1.2 · 交互体验打磨（2026-12-21）
- **就近弹出词卡**：`WordCardModal` 支持桌面端锚点定位（紧贴被点击的高亮词自动上下避让视口），移动端回退为底部浮层。
- **分段点读与高亮跟随**：每段段号下方增加独立朗读按钮，朗读时当前段落柔和底色高亮，支持随时切换语速。
- **词表即时反馈与快捷键**：输入框下方实时展示解析后的目标词小标签（支持单项移除与一键清空）；支持 `Cmd/Ctrl + Enter` 快速生成、`Esc` 关闭弹窗/词卡。
- **生成骨架屏与一键重写**：生成中在正文区展示纸张骨架动画；状态栏新增「换一篇（同词重写）」与「更简单重写（自动降一档学段并缩短篇幅）」。
- **历史与生词本增强**：抽屉新增搜索筛选与 JSON 导出/导入备份合并，方便老师保存与迁移课例。

### V1.3 · 移除示例数据与右侧固定单词精解栏（2026-12-21）
- **删除全部示例数据**：移除 `DEMO_LESSON` 与 `SAMPLE_WORD_SETS`，初始进入干净的空状态引导页（提示先配置 API 与输入单词，若有历史记录可快速打开）。
- **词汇表交互收敛**：点击「本课词汇表（Word Bank）」中的生词不再弹出/切换词卡，仅保留独立发音与收藏按钮。
- **右侧固定单词精解栏（`WordCardPanel.tsx`）**：点击精读正文中的高亮单词后，统一在右侧固定栏展示完整学习内容：
  - 词性、音标与读音按钮、文中词形变化提示
  - 当前语境释义
  - 常用短语 / 搭配（支持逐条点读）
  - 三个符合当前学段难度的例句造句（含中文翻译与逐句点读）
- 同步扩展 `types.ts` 中的 `WordEntry` 结构与 `llm.ts` 中的 Prompt / JSON 解析逻辑。

### V1.4 · 接入微软 / 谷歌免费语音引擎（2026-12-21）
- 在 `vite.config.ts` 新增 `/api/tts` 转发接口，集成：
  - **微软 Edge 免费神经语音**（`msedge-tts`）：提供 `Aria`、`Jenny`、`Guy`、`Sonia`、`Ryan` 等美音/英音自然音色，支持语速参数。
  - **谷歌在线免费语音**（`google-tts-api`）：支持 `en-US` / `en-GB` 免费合成与慢速切换。
  - **浏览器原生语音**：作为离线与网络不可达时的自动回退兜底。
- 升级 `SettingsModal.tsx` 为「模型与语音配置」，支持切换语音引擎、选择音色并在线试听；`tts.ts` 增加本地音频 Blob 缓存（上限 40 条）与请求中止控制。

---

## 七、后续迭代规划（Roadmap）

- **V1.1 · 体验打磨**
  - 增加流式生成状态提示与“仅重写遗漏词/更简单重写”一键微调按钮。
  - 补齐 `App.tsx` 中单词卡片点击定位（气泡跟随点击位置而非固定右下角）。
  - 增加历史记录导出/导入（JSON），方便老师跨设备备份课例。
- **V1.2 · 中文生字词模式**
  - 支持汉字/词语输入与 `<ruby>` 拼音标注开关（小学低段刚需）。
  - 增加语文常用字学情约束与古诗/儿歌体裁选项。
- **V2.0 · 教学场景扩展**
  - 内置常见教材单元词库（如 PEP / 人教版 / 外研版）。
  - 接入 OCR 拍照/上传词表图片自动识别目标词。
  - 接入独立后端 API 代理与账号体系，支持班级分享学习单与多端同步。
