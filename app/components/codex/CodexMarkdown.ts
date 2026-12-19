import type { Token } from 'markdown-it'
import {
  tokenize,
  type ShjLanguage,
  type ShjToken,
} from '@speed-highlight/core'
import {
  Fragment,
  computed,
  defineComponent,
  h,
  nextTick,
  onMounted,
  onUpdated,
  onUnmounted,
  type PropType,
  ref,
  watch,
  type VNodeChild,
} from 'vue'
import BaseModal from '~/components/base/BaseModal.vue'
import {
  createCodexMarkdownParseCache,
  sanitizeCodexMarkdownLink,
  type CodexMarkdownTokens,
} from '~/utils/codex-markdown'
import { copyCodexText } from '~/utils/codex-presentation'
import {
  ClientPerformanceMetric,
  ClientPerformanceObservation,
} from '~/types/app'
import { Check, Copy, Expand, WrapText } from '@lucide/vue'

const SAFE_CONTAINER_TAGS = new Set([
  'p',
  'blockquote',
  'ul',
  'ol',
  'li',
  'em',
  'strong',
  's',
  'thead',
  'tbody',
  'tr',
])

const SAFE_HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])
const SAFE_TABLE_CELL_TAGS = new Set(['th', 'td'])
const SAFE_TEXT_ALIGN_PATTERN = /^text-align:\s*(left|center|right)\s*;?$/i
const TASK_LIST_PREFIX_PATTERN = /^\[([ xX])\]\s+/
const SHORT_VALUE_CELL_PATTERN =
  /^[\d\s~～\-–—.,:/+%￥$€¥元小时分钟天周月年秒级次项个件只人条个A-Za-z]{1,18}$/

interface CodexMarkdownRenderOptions {
  streaming: boolean
  compactTable?: boolean
}

interface CodexHighlightedCodeSegment {
  content: string
  tokenType: ShjToken | null
}

const CODEX_CODE_LANGUAGE_ALIASES: Readonly<Record<string, ShjLanguage>> = {
  bash: 'bash',
  c: 'c',
  css: 'css',
  diff: 'diff',
  dockerfile: 'docker',
  go: 'go',
  html: 'html',
  javascript: 'js',
  js: 'js',
  json: 'json',
  markdown: 'md',
  md: 'md',
  python: 'py',
  py: 'py',
  rust: 'rs',
  rs: 'rs',
  shell: 'bash',
  sh: 'bash',
  sql: 'sql',
  toml: 'toml',
  ts: 'ts',
  typescript: 'ts',
  xml: 'xml',
  yaml: 'yaml',
  yml: 'yaml',
}

/** 仅接受 fence 首个语言标记，禁止把后续元信息传给高亮器。 */
const resolveCodexCodeLanguage = (info: string): ShjLanguage | null => {
  const language = info.trim().split(/\s+/, 1)[0]?.toLocaleLowerCase()
  return language ? (CODEX_CODE_LANGUAGE_ALIASES[language] ?? null) : null
}

const createPlainCodeSegments = (
  source: string,
): CodexHighlightedCodeSegment[] => [{ content: source, tokenType: null }]

/** 高亮器只返回受控 token；代码文本始终作为 VNode 子节点写入，绝不注入 HTML。 */
const tokenizeCodexCode = async (
  source: string,
  language: ShjLanguage | null,
): Promise<CodexHighlightedCodeSegment[]> => {
  if (!language) return createPlainCodeSegments(source)
  const segments: CodexHighlightedCodeSegment[] = []
  try {
    await tokenize(source, language, (content, tokenType) => {
      if (!content) return
      segments.push({ content, tokenType: tokenType ?? null })
    })
  } catch {
    return createPlainCodeSegments(source)
  }
  return segments.length ? segments : createPlainCodeSegments(source)
}

/**
 * 高亮属于展示增强而非流式内容正确性的一部分。流式时必须保持纯文本，避免每个
 * delta 触发词法分析；终态再异步补齐 token，且过期任务不可覆盖新版本代码。
 */
const CodexHighlightedCode = defineComponent({
  name: 'CodexHighlightedCode',
  props: {
    info: {
      required: true,
      type: String as PropType<string>,
    },
    source: {
      required: true,
      type: String as PropType<string>,
    },
    streaming: {
      required: true,
      type: Boolean,
    },
  },
  setup(props) {
    const segments = ref<CodexHighlightedCodeSegment[]>(
      createPlainCodeSegments(props.source),
    )
    let renderGeneration = 0

    watch(
      () => [props.source, props.info, props.streaming] as const,
      async ([source, info, streaming]) => {
        const generation = renderGeneration + 1
        renderGeneration = generation
        if (streaming) {
          segments.value = createPlainCodeSegments(source)
          return
        }
        const highlighted = await tokenizeCodexCode(
          source,
          resolveCodexCodeLanguage(info),
        )
        if (generation === renderGeneration) segments.value = highlighted
      },
      { immediate: true },
    )

    onUnmounted(() => {
      renderGeneration += 1
      segments.value = []
    })

    return () =>
      h(
        'code',
        {
          class: props.streaming
            ? 'codex-markdown-code-streaming'
            : 'codex-markdown-code-highlighted',
        },
        segments.value.map((segment) =>
          segment.tokenType
            ? h(
                'span',
                { class: `codex-markdown-highlight-${segment.tokenType}` },
                segment.content,
              )
            : segment.content,
        ),
      )
  },
})

/** 复制原文快照。延迟返回的写入结果不能覆盖后一次操作或已卸载的条目。 */
export const CodexMarkdownCopy = defineComponent({
  name: 'CodexMarkdownCopy',
  props: {
    source: { type: String, required: true },
    label: { type: String, required: true },
    code: { type: Boolean, default: false },
  },
  setup(props) {
    const copied = ref(false)
    const failure = ref('')
    const manualText = ref<string | null>(null)
    let request = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const reset = () => {
      request++
      clearTimeout(timer)
      copied.value = false
      failure.value = ''
      manualText.value = null
    }
    const copy = async () => {
      reset()
      const current = request
      const source = props.source
      const result = await copyCodexText(source)
      if (current !== request) return
      if (!result.ok) {
        failure.value = result.reason
        manualText.value = source
        return
      }
      copied.value = true
      timer = setTimeout(reset, 2000)
    }
    onUnmounted(reset)
    return () => {
      const title =
        props.label === '复制回答' ? '复制回答（完整 Markdown）' : props.label
      return h(Fragment, null, [
        h(
          'button',
          {
            type: 'button',
            class: props.code
              ? 'codex-markdown-code-action'
              : 'codex-markdown-copy-action',
            title: copied.value ? '已复制' : title,
            'aria-label': copied.value ? '已复制' : title,
            onClick: copy,
          },
          [
            h(copied.value ? Check : Copy, {
              class: ['size-3.5', copied.value ? 'text-success' : ''],
              'aria-hidden': 'true',
            }),
            h(
              'span',
              { class: props.code && !copied.value ? 'hidden sm:inline' : '' },
              copied.value ? '已复制' : props.code ? '复制' : props.label,
            ),
          ],
        ),
        h(
          'span',
          {
            role: 'status',
            class: failure.value ? 'w-full text-xs text-danger' : 'sr-only',
          },
          copied.value ? '已复制到剪贴板' : failure.value,
        ),
        manualText.value !== null
          ? h('div', { class: 'grid w-full min-w-0 gap-1 text-xs' }, [
              h('textarea', {
                readonly: true,
                rows: 4,
                value: manualText.value,
                'aria-label': '手动选择复制原文',
                class:
                  'w-full min-w-0 rounded-md border border-line bg-surface p-2 font-mono text-xs text-ink select-all',
                onFocus: (event: FocusEvent) => {
                  const field = event.target as HTMLTextAreaElement
                  field.select()
                },
              }),
              h(
                'button',
                {
                  type: 'button',
                  class: 'min-h-8 justify-self-end px-2 text-accent',
                  onClick: reset,
                },
                '收起手动复制框',
              ),
            ])
          : null,
      ])
    }
  },
})

/**
 * R02 & R03: 带持久化换行偏好、真实横向溢出指示和真实复制反馈的代码块。
 * 窄容器默认软换行，切回原样时仅在真实溢出时提示可横向滚动，复制始终取原文。
 */
const CodexMarkdownCodeBlock = defineComponent({
  name: 'CodexMarkdownCodeBlock',
  props: {
    info: { type: String, required: true },
    source: { type: String, required: true },
    streaming: { type: Boolean, required: true },
  },
  setup(props) {
    const uiStore = useCodexUiStore()
    const preRef = ref<HTMLElement | null>(null)
    const blockRef = ref<HTMLElement | null>(null)
    const isNarrowContainer = ref(false)
    const hasHorizontalOverflow = ref(false)
    const canScrollRight = ref(false)
    let observer: ResizeObserver | null = null

    const isWrapped = computed(() => {
      if (uiStore.codeWrapPreference === 'wrap') return true
      if (uiStore.codeWrapPreference === 'nowrap') return false
      return isNarrowContainer.value
    })

    const syncOverflow = (): void => {
      const pre = preRef.value
      const block = blockRef.value
      if (block) {
        isNarrowContainer.value =
          block.clientWidth > 0 && block.clientWidth < 560
      }
      if (!pre || isWrapped.value) {
        hasHorizontalOverflow.value = false
        canScrollRight.value = false
        return
      }
      const overflowing = pre.scrollWidth - pre.clientWidth > 1
      hasHorizontalOverflow.value = overflowing
      canScrollRight.value =
        overflowing && pre.scrollLeft + pre.clientWidth < pre.scrollWidth - 1
    }

    const toggleWrap = (): void => {
      uiStore.setCodeWrapPreference(isWrapped.value ? 'nowrap' : 'wrap')
      void nextTick(syncOverflow)
    }

    onMounted(() => {
      syncOverflow()
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(syncOverflow)
        if (blockRef.value) observer.observe(blockRef.value)
        if (preRef.value) observer.observe(preRef.value)
      }
    })

    onUnmounted(() => {
      observer?.disconnect()
      observer = null
    })

    watch([() => props.source, isWrapped], () => {
      void nextTick(syncOverflow)
    })

    return () => {
      const language = props.info.trim().split(/\s+/)[0] || 'text'
      return h(
        'section',
        { ref: blockRef, class: 'codex-markdown-code-block' },
        [
          h('div', { class: 'codex-markdown-code-actions' }, [
            h('span', { class: 'codex-markdown-code-language' }, language),
            hasHorizontalOverflow.value && !isWrapped.value
              ? h('span', { class: 'codex-markdown-scroll-hint' }, '可横向滚动')
              : null,
            h(
              'button',
              {
                'aria-label': isWrapped.value ? '关闭代码换行' : '开启代码换行',
                class: [
                  'codex-markdown-code-action',
                  isWrapped.value ? 'codex-markdown-code-action--active' : '',
                ],
                title: isWrapped.value ? '关闭代码换行' : '开启代码换行',
                type: 'button',
                onClick: toggleWrap,
              },
              [
                h(WrapText, { 'aria-hidden': 'true', class: 'size-3.5' }),
                h(
                  'span',
                  { class: 'hidden sm:inline' },
                  isWrapped.value ? '已换行' : '换行',
                ),
              ],
            ),
            h(CodexMarkdownCopy, {
              code: true,
              label: '复制代码',
              source: props.source,
            }),
          ]),
          h(
            'div',
            {
              class: [
                'codex-markdown-pre-wrap-host',
                canScrollRight.value
                  ? 'codex-markdown-pre-wrap-host--fade'
                  : '',
              ],
            },
            [
              h(
                'pre',
                {
                  ref: preRef,
                  class: [
                    'codex-markdown-pre',
                    isWrapped.value ? 'codex-markdown-pre-wrapped' : '',
                  ],
                  tabindex: 0,
                  onScroll: syncOverflow,
                },
                [
                  h(CodexHighlightedCode, {
                    info: props.info,
                    source: props.source,
                    streaming: props.streaming,
                  }),
                ],
              ),
            ],
          ),
        ],
      )
    }
  },
})

/**
 * R01: 自适应宽表容器。
 * 短表自然占满无横滚；多列宽表保留表头/短值自然宽度与长列可读最小宽度，
 * 仅在真实溢出时提示右侧内容与提供全宽查看，且首列固定绝不占去过半宽度。
 */
const CodexMarkdownTable = defineComponent({
  name: 'CodexMarkdownTable',
  props: {
    renderTable: {
      type: Function as PropType<() => VNodeChild>,
      required: true,
    },
    columnCount: {
      type: Number,
      required: true,
    },
  },
  setup(props) {
    const scrollerRef = ref<HTMLElement | null>(null)
    const hasOverflow = ref(false)
    const canScrollRight = ref(false)
    const allowStickyFirstCol = ref(false)
    const fullscreenOpen = ref(false)
    let observer: ResizeObserver | null = null

    const syncTableMetrics = (): void => {
      const scroller = scrollerRef.value
      if (!scroller) return
      const overflowing =
        scroller.clientWidth > 0 &&
        scroller.scrollWidth - scroller.clientWidth > 1
      hasOverflow.value = overflowing
      canScrollRight.value =
        overflowing &&
        scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1
      if (!overflowing || props.columnCount < 4) {
        allowStickyFirstCol.value = false
        return
      }
      const firstCell = scroller.querySelector<HTMLElement>('th, td')
      const firstWidth = firstCell?.offsetWidth ?? 0
      allowStickyFirstCol.value =
        firstWidth > 0 && firstWidth <= scroller.clientWidth * 0.42
    }

    onUpdated(syncTableMetrics)
    onMounted(() => {
      void nextTick(syncTableMetrics)
      if (typeof ResizeObserver !== 'undefined' && scrollerRef.value) {
        observer = new ResizeObserver(syncTableMetrics)
        observer.observe(scrollerRef.value)
        const table = scrollerRef.value.querySelector('table')
        if (table) observer.observe(table)
        const first = table?.querySelector('th')
        if (first) observer.observe(first)
      }
    })

    onUnmounted(() => {
      observer?.disconnect()
      observer = null
    })

    return () =>
      h('div', { class: 'codex-markdown-table-block' }, [
        hasOverflow.value
          ? h('div', { class: 'codex-markdown-table-toolbar' }, [
              h(
                'span',
                { class: 'codex-markdown-scroll-hint' },
                canScrollRight.value
                  ? `${props.columnCount} 列表格 · 向右滑动查看更多列`
                  : `${props.columnCount} 列表格 · 可左右滑动`,
              ),
              h(
                'button',
                {
                  type: 'button',
                  class: 'codex-markdown-table-expand',
                  onClick: () => {
                    fullscreenOpen.value = true
                  },
                },
                [
                  h(Expand, { class: 'size-3.5', 'aria-hidden': 'true' }),
                  '全宽查看',
                ],
              ),
            ])
          : null,
        h(
          'div',
          {
            class: [
              'codex-markdown-table-host',
              canScrollRight.value ? 'codex-markdown-table-host--fade' : '',
            ],
          },
          [
            h(
              'div',
              {
                ref: scrollerRef,
                class: [
                  'codex-markdown-table-wrap',
                  allowStickyFirstCol.value
                    ? 'codex-markdown-table-wrap--sticky-first'
                    : '',
                ],
                role: hasOverflow.value ? 'region' : undefined,
                tabindex: hasOverflow.value ? 0 : undefined,
                'aria-label': hasOverflow.value ? '可横向滚动表格' : undefined,
                onScroll: syncTableMetrics,
              },
              [props.renderTable()],
            ),
          ],
        ),
        fullscreenOpen.value
          ? h(
              BaseModal,
              {
                open: fullscreenOpen.value,
                title: `表格全宽查看（${props.columnCount} 列）`,
                size: 'lg',
                onClose: () => {
                  fullscreenOpen.value = false
                },
              },
              {
                default: () =>
                  h('div', { class: 'codex-markdown min-w-0' }, [
                    h(
                      'div',
                      {
                        class:
                          'codex-markdown-table-wrap codex-markdown-table-wrap--modal',
                        tabindex: 0,
                        role: 'region',
                        'aria-label': '全宽表格',
                      },
                      [props.renderTable()],
                    ),
                  ]),
              },
            )
          : null,
      ])
  },
})

const findClosingToken = (
  tokens: readonly Token[],
  openingIndex: number,
): number => {
  const opening = tokens[openingIndex]
  if (!opening) return openingIndex
  const closingType = opening.type.replace('_open', '_close')
  let depth = 1
  for (let index = openingIndex + 1; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token?.type === opening.type) depth += 1
    if (token?.type === closingType) depth -= 1
    if (depth === 0) return index
  }
  return tokens.length
}

const resolveSafeTableCellStyle = (
  token: Token,
): Record<string, string> | undefined => {
  const rawStyle = String(token.attrGet('style') ?? '').trim()
  const match = SAFE_TEXT_ALIGN_PATTERN.exec(rawStyle)
  if (!match?.[1]) return undefined
  return { textAlign: match[1].toLowerCase() }
}

const extractPlainTextFromTokens = (tokens: readonly Token[]): string => {
  let result = ''
  for (const token of tokens) {
    if (token.type === 'inline' && token.children) {
      result += extractPlainTextFromTokens(token.children)
    } else if (token.type === 'text' || token.type === 'code_inline') {
      result += token.content
    }
  }
  return result.trim()
}

const countTableColumns = (tableTokens: readonly Token[]): number => {
  let maxCols = 0
  let currentCols = 0
  let inRow = false
  for (const token of tableTokens) {
    if (token.type === 'tr_open') {
      inRow = true
      currentCols = 0
    } else if (token.type === 'tr_close') {
      inRow = false
      if (currentCols > maxCols) maxCols = currentCols
    } else if (
      inRow &&
      (token.type === 'th_open' || token.type === 'td_open')
    ) {
      currentCols += 1
    }
  }
  return maxCols
}

const resolveTableCellClass = (tag: string, text: string): string => {
  if (tag === 'th') {
    return text.length <= 14
      ? 'codex-table-cell--head-nowrap'
      : 'codex-table-cell--long'
  }
  if (!text) return 'codex-table-cell--short'
  if (SHORT_VALUE_CELL_PATTERN.test(text) || text.length <= 8) {
    return 'codex-table-cell--short'
  }
  if (text.length >= 20) {
    return 'codex-table-cell--long'
  }
  return 'codex-table-cell--medium'
}

/**
 * R06: 检查 list_item 内部首个段落的首个纯文本 token 是否是 GFM 任务列表标记（[ ] / [x]），
 * 仅处理文本 token，绝不误伤行内代码或普通列表。
 */
const inspectTaskListItem = (
  innerTokens: readonly Token[],
): {
  checked: boolean
  inlineIndex: number
  textChildIndex: number
  strippedContent: string
} | null => {
  for (let i = 0; i < innerTokens.length; i += 1) {
    const token = innerTokens[i]
    if (!token) continue
    if (token.type === 'paragraph_open') continue
    if (token.type === 'inline') {
      const children = token.children ?? []
      const firstChild = children[0]
      if (!firstChild || firstChild.type !== 'text') return null
      if (!TASK_LIST_PREFIX_PATTERN.test(token.content)) return null
      const match = TASK_LIST_PREFIX_PATTERN.exec(firstChild.content)
      if (!match?.[1]) return null
      return {
        checked: match[1].toLowerCase() === 'x',
        inlineIndex: i,
        textChildIndex: 0,
        strippedContent: firstChild.content.slice(match[0].length),
      }
    }
    return null
  }
  return null
}

const renderTokenSequence = (
  tokens: readonly Token[],
  options: CodexMarkdownRenderOptions,
): VNodeChild[] => {
  const nodes: VNodeChild[] = []
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (!token || token.nesting === -1) continue
    if (token.type === 'inline') {
      nodes.push(...renderTokenSequence(token.children ?? [], options))
      continue
    }
    if (token.type === 'text' || token.type.startsWith('html_')) {
      nodes.push(token.content)
      continue
    }
    if (token.type === 'softbreak' || token.type === 'hardbreak') {
      nodes.push(h('br'))
      continue
    }
    if (token.type === 'code_inline') {
      nodes.push(h('code', { class: 'codex-markdown-code' }, token.content))
      continue
    }
    if (token.type === 'fence' || token.type === 'code_block') {
      nodes.push(
        h(CodexMarkdownCodeBlock, {
          key: `code-${index}`,
          info: token.info,
          source: token.content,
          streaming: options.streaming,
        }),
      )
      continue
    }
    if (token.type === 'image') {
      nodes.push(token.content || token.attrGet('alt') || '[图片]')
      continue
    }
    if (token.nesting !== 1) {
      if (token.content) nodes.push(token.content)
      continue
    }

    const closingIndex = findClosingToken(tokens, index)
    const innerTokens = tokens.slice(index + 1, closingIndex)

    // R06: 只读 GFM 任务清单项渲染
    if (token.type === 'list_item_open') {
      const taskInfo = inspectTaskListItem(innerTokens)
      if (taskInfo) {
        const clonedInner = innerTokens.map((innerToken, idx) => {
          if (idx !== taskInfo.inlineIndex || !innerToken.children) {
            return innerToken
          }
          const patchedChildren = innerToken.children.map((child, childIdx) =>
            childIdx === taskInfo.textChildIndex
              ? ({ ...child, content: taskInfo.strippedContent } as Token)
              : child,
          )
          return { ...innerToken, children: patchedChildren } as Token
        })
        const taskChildren = renderTokenSequence(clonedInner, options)
        nodes.push(
          h(
            'li',
            {
              class: [
                'codex-markdown-task-item',
                taskInfo.checked ? 'codex-markdown-task-item--done' : '',
              ],
            },
            [
              h(
                'span',
                {
                  class: [
                    'codex-task-checkbox',
                    taskInfo.checked ? 'codex-task-checkbox--checked' : '',
                  ],
                  role: 'img',
                  'aria-label': taskInfo.checked ? '已完成' : '待办',
                },
                taskInfo.checked
                  ? [h(Check, { class: 'size-3', 'aria-hidden': 'true' })]
                  : [],
              ),
              h('div', { class: 'codex-markdown-task-content' }, taskChildren),
            ],
          ),
        )
        index = closingIndex
        continue
      }
    }

    if (token.type === 'table_open') {
      const colCount = countTableColumns(innerTokens)
      nodes.push(
        h(CodexMarkdownTable, {
          key: `table-${index}`,
          columnCount: colCount,
          renderTable: () =>
            h(
              'table',
              {
                class: [
                  'codex-markdown-table',
                  colCount >= 4 ? 'codex-markdown-table--wide' : '',
                ],
              },
              renderTokenSequence(innerTokens, {
                ...options,
                compactTable: colCount <= 3,
              }),
            ),
        }),
      )
      index = closingIndex
      continue
    }

    const children = renderTokenSequence(innerTokens, options)
    if (token.type === 'link_open') {
      const href = sanitizeCodexMarkdownLink(token.attrGet('href'))
      nodes.push(
        href
          ? h(
              'a',
              {
                href,
                rel: 'nofollow noopener noreferrer',
                target: '_blank',
              },
              children,
            )
          : h('span', children),
      )
    } else if (token.type === 'heading_open') {
      const headingTag = SAFE_HEADING_TAGS.has(token.tag) ? token.tag : 'h3'
      const levelClass =
        headingTag === 'h1'
          ? 'codex-markdown-heading--h1'
          : headingTag === 'h2'
            ? 'codex-markdown-heading--h2'
            : headingTag === 'h3'
              ? 'codex-markdown-heading--h3'
              : 'codex-markdown-heading--h4'
      nodes.push(
        h(
          headingTag,
          { class: ['codex-markdown-heading', levelClass] },
          children,
        ),
      )
    } else if (SAFE_TABLE_CELL_TAGS.has(token.tag)) {
      const cellText = extractPlainTextFromTokens(innerTokens)
      const shrinkText =
        options.compactTable && !SHORT_VALUE_CELL_PATTERN.test(cellText)
      nodes.push(
        h(
          token.tag,
          {
            scope: token.tag === 'th' ? 'col' : undefined,
            class: shrinkText
              ? undefined
              : resolveTableCellClass(token.tag, cellText),
            style: {
              ...resolveSafeTableCellStyle(token),
              ...(options.compactTable
                ? { paddingInline: 'clamp(0.25rem, 1.6vw, 0.75rem)' }
                : {}),
              ...(shrinkText
                ? { overflowWrap: 'anywhere', wordBreak: 'normal' }
                : {}),
            },
          },
          children,
        ),
      )
    } else {
      const tag = SAFE_CONTAINER_TAGS.has(token.tag) ? token.tag : 'span'
      nodes.push(h(tag, children))
    }
    index = closingIndex
  }
  return nodes
}

export default defineComponent({
  name: 'CodexMarkdown',
  props: {
    partial: { type: Boolean, default: false },
    copyable: {
      default: false,
      type: Boolean,
    },
    source: {
      type: String as PropType<string>,
      required: true,
    },
    streaming: {
      default: false,
      type: Boolean,
    },
  },
  setup(props) {
    const cache = createCodexMarkdownParseCache()
    const performanceDiagnostics = useCodexClientPerformanceDiagnostics()
    const parsedTokens = ref<CodexMarkdownTokens>(Object.freeze([]))
    /** 流式时只重解析可变尾部；终态统一改用规范化完整结果。 */
    watch(
      () => [props.source, props.streaming] as const,
      ([source, streaming]) => {
        const parsingStartedAt = performance.now()
        parsedTokens.value = cache.render(source, !streaming).tokens
        performanceDiagnostics.record({
          metric: ClientPerformanceMetric.MarkdownDurationMilliseconds,
          observation: ClientPerformanceObservation.Observed,
          value: performance.now() - parsingStartedAt,
        })
      },
      { immediate: true },
    )

    onUnmounted(() => cache.clear())

    return () =>
      h(Fragment, null, [
        ...renderTokenSequence(parsedTokens.value, {
          streaming: props.streaming,
        }),
        props.copyable && props.source
          ? h('div', { class: 'codex-markdown-footer-actions flex-wrap' }, [
              h(CodexMarkdownCopy, {
                source: props.source,
                label:
                  props.streaming || props.partial
                    ? '复制已有内容'
                    : '复制完整 Markdown',
              }),
            ])
          : null,
      ])
  },
})
