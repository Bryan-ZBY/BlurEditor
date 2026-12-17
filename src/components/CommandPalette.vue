<template>
  <Teleport to="body">
    <div v-if="visible" class="command-palette-overlay" @click.self="close">
      <div class="command-palette glass" :class="{ 'is-dark': isDark }">
        <div class="command-palette-header">
          <div class="command-search">
            <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              ref="inputRef"
              v-model="query"
              type="text"
              placeholder="搜索文件、正文、#章节、>命令、:行号"
              @keydown.enter="enter"
              @keydown.arrow-down.prevent="move(1)"
              @keydown.arrow-up.prevent="move(-1)"
              @keydown.escape.prevent="close"
            />
          </div>
          <button class="icon-btn" @click="close" title="关闭">×</button>
        </div>

        <div class="command-sections custom-scrollbar" ref="resultsRef">
          <div v-for="group in groupedResults" :key="group.name" class="command-group">
            <div class="command-group-title">
              <span>{{ group.name }}</span>
              <span>{{ group.results.length }}</span>
            </div>
            <button
              v-for="(result, index) in group.results"
              :key="result.id"
              class="command-item"
              :class="{ active: group.start + index === activeIndex }"
              @mousedown.prevent
              @click="runResult(result)"
              @keydown.space.prevent.stop="!$event.repeat && preview(group.start + index)"
              @mouseenter="activeIndex = group.start + index"
            >
              <span class="result-kind">{{ result.badge }}</span>
              <span class="result-copy">
                <span class="command-title" v-html="highlightResultText(result.title)"></span>
                <span class="command-hint" v-html="highlightResultText(result.hint)"></span>
              </span>
              <span class="result-action">{{ result.actionLabel }}</span>
            </button>
          </div>
          <div v-if="flattenedResults.length === 0" class="command-empty">
            <p>没有找到匹配结果</p>
            <span>试试文件名、正文关键词、章节或命令名称</span>
          </div>
        </div>

        <div class="command-footer">
          <button v-if="starPaths.length" class="to-stars" @click="emit('stars', { query, paths:starPaths })">
            <Orbit :size="15"/>在星图中查看 {{starPaths.length}} 篇
          </button>
          <span><kbd>↑↓</kbd> 选择</span>
          <span><kbd>Enter</kbd> 打开</span>
          <button v-if="canPreview(flattenedResults[activeIndex])" @click="preview(activeIndex)"><kbd>Shift</kbd> + <kbd>Enter</kbd> 预览</button>
        </div>
      </div>
    </div>
    <QuickLook ref="quick" :catalog="catalog" :files="files" :theme="theme" @open="runResult" />
  </Teleport>
</template>

<script setup>
import { fuzzy, queryOptions, summarize, findMatches } from '../services/search.js'
import { documentModel } from '../services/structure.js'
import { computed, shallowRef, ref, watch, nextTick, onMounted } from 'vue'
import QuickLook from './QuickLook.vue'
import { Orbit } from '@lucide/vue'

const props = defineProps({
  visible: { type: Boolean, default: false },
  isDark: { type: Boolean, default: false },
  commands: { type: Array, default: () => [] },
  catalog: Object,
  theme: String,
  files: { type: Array, default: () => [] }
})

const emit = defineEmits(['close', 'execute', 'open-file', 'stars'])

const query = ref('')
const activeIndex = ref(0)
const inputRef = ref(null)
const resultsRef = ref(null)

const extras = computed(() => {
  if (!props.visible) return []
  const indexed = new Set(props.catalog.files.value.map(f => f.entry.path))
  return props.files.filter(d => !d.guide && (!d.entry || !indexed.has(d.entry.path)))
})
const openDocs = computed(() =>
  extras.value.map(d => ({
    ...summarize(d.content, d.entry || { name: d.name }, documentModel(d)),
    entry: d.entry,
    id: d.id
  }))
)
const body = shallowRef([])
watch([query, props.catalog.files, extras], ([term], _, cleanup) => {
  body.value = []
  const options = queryOptions(term)
  if (!term.trim() || !['all', 'exact', 'is:', 'has:'].includes(options.kind)) return
  let cancel
  const timer = setTimeout(() => {
    const openHits = extras.value.flatMap((d,i) =>
      findMatches(d.content, options.kind, options.term, false, 12, openDocs.value[i].features).map(row => ({
        ...row,
        fileId: d.id,
        name: d.name
      }))
    )
    cancel = props.catalog.search(
      term,
      false,
      false,
      rows => {
        body.value = openHits
          .concat(rows)
          .slice(0, 12)
          .map((i, n) => ({
            id: 'body:' + n,
            fileId: i.fileId,
            entry: i.entry,
            lineIndex: i.line,
            query: i.query,
            column: i.column,
            group: '正文',
            badge: '正文',
            title: i.name || i.entry.name,
            hint: '第 ' + (i.line + 1) + ' 行 · ' + i.before + i.query + i.after,
            actionLabel: '定位'
          }))
      },
      () => {},
      12,
      true
    )
  }, 140)
  cleanup(() => {
    clearTimeout(timer)
    cancel?.()
  })
})
const allResults = computed(() => {
  const { kind, term } = queryOptions(query.value)
  if (kind === ':')
    return /^\d+$/.test(term)
      ? [
          {
            id: 'jump',
            title: '跳转至第 ' + term + ' 行',
            lineIndex: Math.max(0, Number(term) - 1),
            group: '定位',
            badge: '行',
            actionLabel: '跳转'
          }
        ]
      : []
  const commands = ['>', 'all'].includes(kind) ? commandResults(term) : []
  if (!query.value.trim() || kind === '>') return commands
  const docs = props.catalog.files.value.concat(openDocs.value)
  const results = []
  if (['file:', 'path:', 'all', 'ext:'].includes(kind)) {
    const files =
      kind === 'ext:'
        ? docs.filter(f => f.name.toLowerCase().endsWith('.' + term.toLowerCase())).slice(0, 12)
        : fuzzy(docs, term, f => (kind === 'path:' ? f.entry?.path || f.name : f.key), 12)
    for (const f of files)
      results.push({
        id: 'file:' + results.length,
        fileId: f.id,
        entry: f.entry,
        title: f.name,
        group: '文件',
        badge: '文件',
        hint: f.entry?.path || '未保存',
        actionLabel: '打开'
      })
  }
  if (kind === 'all' || kind === '#') {
    const headings = docs.flatMap(f => f.headings.map(h => ({ f, h })))
    for (const { f, h } of fuzzy(headings, term, v => v.h.key, 12))
      results.push({
        id: 'heading:' + results.length,
        fileId: f.id,
        entry: f.entry,
        title: h.text,
        hint: f.name + ' · 第 ' + (h.line + 1) + ' 行',
        group: '章节',
        badge: '§',
        lineIndex: h.line,
        actionLabel: '定位'
      })
  }
  return [...results, ...commands, ...body.value]
})

const groupedResults = computed(() => {
  const groups = []
  allResults.value.forEach(result => {
    let group = groups.find(item => item.name === result.group)
    if (!group) {
      group = { name: result.group, results: [] }
      groups.push(group)
    }
    group.results.push(result)
  })
  let cursor = 0
  for (const group of groups) {
    group.start = cursor
    cursor += group.results.length
  }

  return groups
})

const flattenedResults = computed(() => groupedResults.value.flatMap(group => group.results))
// Keep the palette's actual matches, including body hits and advanced queries.
const starPaths = computed(() => {
  const paths = new Set(flattenedResults.value.map(r => r.entry?.path).filter(Boolean))
  if (!paths.size) return []
  const indexed = new Set(props.catalog.files.value.map(f => f.entry.path))
  return [...paths].filter(path => indexed.has(path))
})

function commandResults(q) {
  const source = props.commands || []
  const filtered = fuzzy(source, q, c => [c.title, c.hint, ...(c.tags || [])].join(' '), 24)
  return filtered.slice(0, 12).map(command => ({
    id: command.id,
    type: 'command',
    group: q ? '命令' : command.group || '命令',
    badge: '命令',
    title: command.title,
    hint: command.hint,
    actionLabel: '执行',
    command
  }))
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function highlightResultText(value) {
  const text = escapeHtml(value)
  const q = query.value.trim()
  if (!q) return text

  const escapedQuery = escapeHtml(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return text.replace(new RegExp(`(${escapedQuery})`, 'gi'), '<mark>$1</mark>')
}

function move(delta) {
  const total = flattenedResults.value.length
  if (total === 0) return
  activeIndex.value = (activeIndex.value + delta + total) % total
  scrollToActive()
}

const quick = ref(null)
const canPreview = result => result?.entry || result?.fileId
function preview(i) {
  const result = flattenedResults.value[i]
  if (!canPreview(result)) return
  const list = flattenedResults.value.filter(canPreview)
  quick.value.show(list, list.indexOf(result))
}

function enter(event) {
  if (event.isComposing) return
  event.preventDefault()
  if (event.shiftKey) preview(activeIndex.value)
  else runCurrent()
}

function runCurrent() {
  const result = flattenedResults.value[activeIndex.value]
  if (!result) return
  runResult(result)
}

function runResult(result) {
  if (result.type === 'command') {
    emit('execute', result.command)
  } else {
    emit('open-file', {
      fileId: result.fileId,
      lineIndex: result.lineIndex,
      column: result.column,
      source: result.type,
      query: result.query || '',
      entry: result.entry
    })
  }
  close()
}

function scrollToActive() {
  nextTick(() => {
    const container = resultsRef.value
    const activeItem = container?.querySelector('.command-item.active')
    activeItem?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  })
}

function close() {
  emit('close')
}

function focusInput() {
  nextTick(() => {
    inputRef.value?.focus()
  })
}

watch(
  () => props.visible,
  val => {
    if (!val) {
      query.value = ''
      activeIndex.value = 0
      return
    }
    focusInput()
  }
)

watch(query, () => {
  activeIndex.value = 0
})

onMounted(() => {
  if (props.visible) {
    focusInput()
  }
})
</script>

<style scoped>
.command-palette-overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: var(--backdrop);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 9vh;
  animation: fadeIn 0.15s ease;
}

.command-palette {
  width: 720px;
  max-width: calc(100vw - 2rem);
  border-radius: 0.9rem;
  border: 1px solid var(--border-color);
  background: var(--menu-bg);
  color: var(--text-primary);
  box-shadow: var(--dialog-shadow);
  overflow: hidden;
}

.command-palette-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.65rem;
  border-bottom: 1px solid var(--border-color);
}

.command-search {
  flex: 1;
  position: relative;
  display: flex;
  align-items: center;
}

.search-icon {
  width: 1.15rem;
  height: 1.15rem;
  position: absolute;
  left: 0.7rem;
  color: var(--text-muted);
  pointer-events: none;
}

.command-search input {
  width: 100%;
  height: 2.6rem;
  border-radius: 0.65rem;
  border: 1px solid var(--border-color);
  background: transparent;
  color: inherit;
  padding: 0 0.8rem 0 2.55rem;
  font-size: 0.95rem;
  outline: none;
}
.command-search input:focus {border-color:var(--reading-accent);box-shadow:0 0 0 3px var(--reading-tint)}
.command-search:focus-within .search-icon {color:var(--reading-accent)}

.icon-btn {
  width: 2.2rem;
  height: 2.2rem;
  border-radius: 0.6rem;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}

.icon-btn:hover {
  color: var(--text-primary);
  background: var(--hover-bg);
}

.command-sections {
  max-height: 58vh;
  overflow: auto;
  padding: 0.55rem;
}

.command-group {
  margin-bottom: 0.75rem;
}

.command-group:last-child {
  margin-bottom: 0;
}

.command-group-title {
  display: flex;
  justify-content: space-between;
  padding: 0.2rem 0.4rem 0.45rem;
  font-size: 0.72rem;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.command-item {
  width: 100%;
  display: grid;
  grid-template-columns: 2.8rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.65rem;
  padding: 0.58rem 0.65rem;
  text-align: left;
  background: transparent;
  border: 0;
  border-radius: 0.55rem;
  color: inherit;
  cursor: pointer;
}

.command-item:hover {background:var(--hover-bg)}
.command-item.active {background:var(--reading-tint)}

.result-kind {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.5rem;
  height: 1.45rem;
  border-radius: 0.45rem;
  background: var(--reading-tint);
  color: var(--reading-accent);
  font-size: 0.7rem;
  font-weight: 700;
}

.result-copy {
  min-width: 0;
  display: grid;
  gap: 0.16rem;
}

.command-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.9rem;
  font-weight: 600;
}

.command-hint {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.72rem;
  color: var(--text-muted);
}

:deep(mark) {
  padding: 0.02rem 0.14rem;
  border-radius: 0.2rem;
  background: var(--match);
  color: var(--text-primary);
}

.result-action {
  color: var(--text-muted);
  font-size: 0.72rem;
}

.command-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 1rem;
  border-top: 1px solid var(--border-color);
  padding: 0.55rem 0.8rem;
  color: var(--text-muted);
  font-size: 0.72rem;
}

.to-stars {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-right: auto;
  color: var(--reading-accent);
}
.to-stars:hover { text-decoration: underline }

.command-empty {
  color: var(--text-muted);
  text-align: center;
  padding: 2rem 1rem;
}

.command-empty p {
  margin: 0 0 0.35rem;
  color: var(--text-primary);
}

.command-empty span {
  font-size: 0.78rem;
}

kbd {
  padding: 0 0.28rem;
  border-radius: 0.25rem;
  border: 1px solid var(--border-color);
  background: var(--editor-bg);
  font-size: 0.68rem;
}

@media (max-width: 720px) {
  .command-footer {
    justify-content: flex-start;
    flex-wrap: wrap;
  }

  .command-item {
    grid-template-columns: 2.8rem minmax(0, 1fr);
  }

  .result-action {
    display: none;
  }
}
</style>
