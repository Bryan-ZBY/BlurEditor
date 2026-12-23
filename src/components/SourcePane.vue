<template>
  <aside v-if="active" ref="panel" class="source-pane" aria-label="源码预览" @keydown="keys">
    <header>
      <div class="source-tabs" role="tablist" aria-label="源码文件">
        <div v-for="tab in tabs" :key="tab.id" class="source-tab" :class="{selected:active===tab}">
          <button role="tab" :aria-selected="active===tab" :data-tip="tab.entry.path"
            @click="activate(tab)" @auxclick.middle.prevent="close(tab)">
            <FileCode2 :size="16"/><span>{{ tab.entry.name }}</span>
          </button>
          <button :aria-label="'关闭 '+tab.entry.name" @click="close(tab)"><X :size="14"/></button>
        </div>
      </div>
      <button v-tip aria-label="关闭源码分屏" @click="closeAll"><PanelRightClose :size="17"/></button>
    </header>
    <div class="source-tools">
      <span class="source-path" :data-tip="active.entry.path" dir="rtl"><bdi>{{ active.entry.path }}</bdi></span>
      <button v-tip aria-label="查找源码" aria-keyshortcuts="Control+F" :aria-pressed="finding" @click="find">
        <Search :size="16"/>
      </button>
      <button v-tip aria-label="复制全部源码" @click="copy"><Check v-if="copied" :size="16"/><Copy v-else :size="16"/></button>
      <button v-tip aria-label="重新读取源码" @click="refresh"><RefreshCw :size="15"/></button>
      <div v-if="fs.desktop" class="ide" @focusout="leaveMenu">
        <button v-tip aria-label="用外部编辑器打开" :aria-expanded="menu" @click="menu=!menu">
          <ExternalLink :size="16"/>
        </button>
        <div v-if="menu" class="ide-menu">
          <button @click="external('vscode')">VS Code</button>
          <button @click="external('vs')">Visual Studio</button>
        </div>
      </div>
    </div>
    <div v-if="finding" class="find-strip">
      <input ref="input" v-model="query" aria-label="查找当前源码" placeholder="查找当前源码"
        @input="search($event.target.value)" @keydown.enter.prevent="step($event.shiftKey ? -1 : 1)" />
      <span aria-live="polite">{{ total ? (index+1)+' / '+total : query ? '未找到' : '' }}</span>
      <button v-tip aria-label="上一处源码匹配" @click="step(-1)"><ChevronUp/></button>
      <button v-tip aria-label="下一处源码匹配" @click="step(1)"><ChevronDown/></button>
      <button v-tip aria-label="关闭源码查找" @click="hideFind"><X/></button>
    </div>
    <code ref="code" :key="active.id" class="hljs source-lines custom-scrollbar" tabindex="0"
      :style="{'--digits': String(active.count).length+'ch'}" :aria-label="active.entry.name+' 只读源码'"
      @scroll.passive="matches?.follow()" @click="clickRow" v-html="active.html"></code>
    <footer>
      <span><LockKeyhole :size="13"/>只读</span>
      <span>{{ active.label }}</span><span>{{ active.encoding }}</span>
      <button v-tip aria-description="返回链接定位行" @click="locate">
        <Crosshair :size="14"/>第 {{ active.line }} 行
      </button>
      <span>共 {{ active.count }} 行</span>
    </footer>
  </aside>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, shallowReactive, shallowRef } from 'vue'
import { Check,ChevronDown, ChevronUp, Copy, Crosshair, ExternalLink, FileCode2, LockKeyhole,
  PanelRightClose, RefreshCw, Search, X } from '@lucide/vue'
import * as fs from '../services/disk.js'
import { decodeDocument } from '../services/documentCodec.js'
import { sourceView } from '../services/sourceView.js'
import { searchPreview } from '../services/previewSearch.js'

const props = defineProps({ doc:Object })
const emit = defineEmits(['notify'])
const tabs = shallowReactive([]), active = shallowRef(null)
const visible = computed(() => !!active.value)
const panel = ref(null), code = ref(null), menu = ref(false)
const finding = ref(false), input = ref(null), query = ref(''), total = ref(0), index = ref(-1)
let matches, request = 0

function report(error) {
  if (error.name !== 'AbortError') emit('notify', error.name === 'NotFoundError'
    ? '找不到链接中的源码文件，请检查相对路径。' : error.message || String(error), 'error')
}

async function open(target, existing = null) {
  const id = ++request, doc = props.doc
  try {
    const requested = existing || await fs.localLinkEntry(doc.entry, target)
    if (id !== request || doc !== props.doc) return
    const file = await fs.readSource(requested)
    if (!file || id !== request || doc !== props.doc) return
    const { entry, bytes } = file
    let old
    for (const tab of tabs) {
      if (await fs.sameEntry(entry, tab.entry)) { old = tab; break }
    }
    if (id !== request || doc !== props.doc) return
    const { content, encoding } = decodeDocument(bytes)
    const same = old && old.content === content
    const view = same ? old : sourceView(content, target.language)
    const line = Math.min(view.count, target.line)
    const tab = { ...view, id:same ? old.id : id, entry, content, encoding, language:target.language,
      folded:same ? old.folded : new Set(), line, end:Math.min(view.count,target.end) }
    if (old) tabs.splice(tabs.indexOf(old), 1, tab)
    else tabs.push(tab)
    activate(tab, true)
    if (target.end > view.count) emit('notify', `文件只有 ${view.count} 行，已定位到第 ${line} 行。`, 'warning')
  } catch (error) {
    if (id === request && doc === props.doc) report(error)
  }
}

function refresh() {
  open(active.value, active.value.entry)
}

async function activate(tab, jump = false) {
  request++
  hideFind()
  menu.value = false
  if (active.value) {
    active.value.top = code.value.scrollTop
    active.value.left = code.value.scrollLeft
  }
  active.value = tab
  await nextTick()
  if (!tab || active.value !== tab) return
  panel.value.querySelector('[aria-selected=true]').scrollIntoView({ block:'nearest', inline:'nearest' })
  const root = code.value
  root.focus({ preventScroll:true })
  for (const row of root.querySelectorAll('.target')) row.classList.remove('target')
  for (let n = tab.line; n <= tab.end; n++) root.children[n-1].classList.add('target')
  if (tab.folded.size) paintFolds()
  if (jump) locate()
  else root.scrollTo(tab.left, tab.top)
}

function close(tab) {
  const i = tabs.indexOf(tab)
  tabs.splice(i, 1)
  if (active.value === tab) activate(tabs[i] || tabs.at(-1) || null)
}
function closeAll() {
  tabs.length = 0
  activate(null)
}

function paintFolds() {
  const { folded, folds } = active.value
  const rows = code.value.children
  let until = -1
  for (let i = 0; i < rows.length; i++) {
    rows[i].classList.toggle('concealed', i <= until)
    if (!folds.has(i)) continue
    const collapsed = folded.has(i)
    rows[i].querySelector('button').setAttribute('aria-expanded', String(!collapsed))
    rows[i].classList.toggle('collapsed', collapsed)
    if (collapsed) until = Math.max(until, folds.get(i))
  }
}
function clickRow(event) {
  const button = event.target.closest('button')
  if (!button) return
  const i = Number(button.closest('.source-row').dataset.sourceLine)-1
  const { folded } = active.value
  if (!folded.delete(i)) folded.add(i)
  paintFolds()
}
function reveal(first, last = first) {
  const { folds, folded } = active.value
  const size = folded.size
  for (const start of folded) {
    if (start < last-1 && folds.get(start) >= first-1) folded.delete(start)
  }
  if (folded.size !== size) paintFolds()
}
function locate() {
  const { line, end } = active.value
  reveal(line, end)
  code.value.scrollLeft = 0
  code.value.children[line-1].scrollIntoView({ block:'center', inline:'nearest' })
}

function find() {
  const selection = window.getSelection()
  const text = selection.toString()
  if (code.value.contains(selection.anchorNode) && text && !text.includes('\n')) query.value = text
  finding.value = true
  nextTick(() => {
    input.value?.focus()
    input.value?.select()
    if (query.value) search(query.value)
  })
}
function hideFind() {
  matches?.dispose()
  matches = null
  if (finding.value) code.value?.focus({ preventScroll:true })
  finding.value = false
}
function search(text) {
  matches?.dispose()
  matches = text ? searchPreview(code.value, text, false, 'source') : null
  index.value = -1
  total.value = matches?.count || 0
  step(1)
}
function step(direction) {
  if (!matches?.count) return
  index.value = (index.value + direction + total.value) % total.value
  const { target, range } = matches.select(index.value)
  reveal(Number(target.closest('.source-row').dataset.sourceLine))
  target.scrollIntoView({ block:'center', inline:'nearest' })
  const rect = (range || target).getBoundingClientRect()
  const bounds = code.value.getBoundingClientRect()
  if (rect.left < bounds.left + 72 || rect.right > bounds.right)
    code.value.scrollLeft += rect.left - bounds.left - 84
}

const copied=ref(false)
let feedbackTimer
onBeforeUnmount(()=>clearTimeout(feedbackTimer))
async function copy() {
  try {
    await navigator.clipboard.writeText(active.value.content)
    copied.value=true
    clearTimeout(feedbackTimer)
    feedbackTimer=setTimeout(()=>copied.value=false,1400)
  } catch { emit('notify', '复制失败，请选中后按 Ctrl+C。', 'warning') }
}
function leaveMenu(e) {
  if (!e.currentTarget.contains(e.relatedTarget)) menu.value = false
}
async function external(editor) {
  menu.value = false
  try { await fs.openSourceEditor(active.value.entry, editor, active.value.line) }
  catch (error) { report(error) }
}
function keys(e) {
  if (e.isComposing || e.altKey) return
  const key = e.key.toLowerCase()
  if (e.ctrlKey || e.metaKey) {
    if (key === 'f' && !e.shiftKey) find()
    else if (key === 'w') close(active.value)
    else if (key === 'tab') {
      const i = tabs.indexOf(active.value) + (e.shiftKey ? -1 : 1)
      activate(tabs[(i + tabs.length) % tabs.length])
    } else if (key === 'a' && e.target !== input.value) window.getSelection().selectAllChildren(code.value)
    else if (!['s','z','y'].includes(key) || (key !== 's' && e.target === input.value)) return
  } else if (key === 'escape') {
    if (menu.value) menu.value = false
    else if (finding.value) hideFind()
    else close(active.value)
  } else {
    e.stopPropagation()
    return
  }
  e.preventDefault()
  e.stopPropagation()
}

onBeforeUnmount(() => { request++; matches?.dispose() })
defineExpose({ open, visible })
</script>

<style scoped>
.source-pane {
  display:flex; flex-direction:column; flex:none; min-width:0; min-height:0;
  container:source / inline-size; border-left:1px solid var(--border-color-strong);
  background:var(--editor-bg); color:var(--text-secondary); font-size:13px;
}
header, .source-tools, .source-tabs, .source-tab, button, footer, footer span {
  display:flex; align-items:center; min-width:0;
}
header, .source-tools, footer { flex:none; padding:5px 10px; border-bottom:1px solid var(--border-color) }
header { height:45px; background:var(--tabs-bg); gap:8px }
button { flex:none; justify-content:center; width:30px; height:30px; border-radius:6px; gap:6px }
button:hover { background:var(--hover-bg-strong); color:var(--text-primary) }
button[aria-pressed=true], button[aria-expanded=true] { background:var(--reading-tint); color:var(--reading-accent) }
.source-tabs { flex:1; gap:5px; overflow:auto; scrollbar-width:none; height:100% }
.source-tab { flex:none; height:100%; border:1px solid transparent; border-radius:8px; padding:0 4px 0 10px }
.source-tab.selected { background:var(--menu-bg); color:var(--text-primary); border-color:var(--border-color); box-shadow:var(--surface-shadow) }
.source-tab:hover:not(.selected) { background:var(--hover-bg) }
.source-tab [role=tab] { width:auto; max-width:42cqw; background:none; font-weight:500; justify-content:start }
.source-tab svg { flex:none }
.selected [role=tab] svg { color:var(--reading-accent) }
.source-tab button:last-child { width:23px; height:23px; margin-left:5px; color:var(--text-muted) }
.source-tab button:last-child:hover { color:var(--danger) }
.source-tab span, .source-path { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.source-tools { gap:3px; height:46px }
.source-path { text-align:left; flex:1; font-size:12px; padding-inline-end:4px; user-select:text }
.ide { position:relative }
.ide-menu {
  position:absolute; z-index:3; top:calc(100% + 5px); right:0; padding:4px;
  background:var(--menu-bg); border:1px solid var(--border-color); border-radius:8px; box-shadow:var(--overlay-shadow)
}
.ide-menu button { width:130px; padding-inline:10px; justify-content:start }
.find-strip { gap:4px; padding:6px 10px }
.find-strip input { flex:1; width:0 }
.find-strip span { margin:0 5px; font-variant-numeric:tabular-nums }
footer { border:none; border-top:1px solid var(--border-color); min-height:33px; gap:14px; font-size:12px; white-space:nowrap }
footer span { gap:5px }
footer button { margin-left:auto; color:var(--reading-accent); width:auto; height:20px; padding:0 4px }
@container source (max-width:410px) {
  footer { gap:7px }
  footer span:nth-child(3) { display:none }
}
.source-lines {
  --line-focus:color-mix(in srgb, var(--reading-accent) 16%, var(--editor-bg));
  display:grid; grid-template-columns:minmax(100%, max-content); align-content:start;
  flex:1; min-height:0; overflow:auto; overflow-anchor:none; overscroll-behavior:contain;
  font:14px/23px "Cascadia Mono",var(--code-font); font-variant-ligatures:none;
  padding-block:10px; tab-size:4; color:var(--code-fg); background:var(--editor-bg); outline:none;
  user-select:text; cursor:text; white-space:pre;
}
/* Inline Markdown fences always use dark panels. The source pane follows the editor canvas. */
.source-pane.light .source-lines {
  --code-fg:var(--text-primary); --code-muted:#626b74; --code-keyword:#9f2348;
  --code-name:#6431a3; --code-string:#115580; --code-number:#175d90; --code-attr:#005f60;
}
.source-lines :deep(.source-row) { display:block; min-height:23px; padding-right:24px; background:var(--editor-bg) }
.source-lines :deep(.target) { background:var(--line-focus) }
.source-lines :deep(.source-gutter) {
  display:inline-block; position:sticky; left:0; z-index:1; vertical-align:top;
  width:calc(var(--digits) + 37px); margin-right:12px; padding-right:22px;
  text-align:right; background:inherit; border-right:1px solid var(--border-color);
  color:var(--text-muted); user-select:none; cursor:default; font-size:13px;
}
.source-lines :deep(.source-gutter::before) { content:attr(data-number) }
.source-lines :deep(.target .source-gutter) {
  box-shadow:inset 3px 0 var(--reading-accent); color:var(--reading-accent); font-weight:600;
}
.source-lines :deep(.source-gutter button) {
  position:absolute; top:2px; right:0; width:19px; height:19px; border-radius:4px;
}
.source-lines :deep(.source-gutter button:hover) { background:var(--hover-bg-strong) }
.source-lines :deep(.source-gutter button::before) {
  content:""; display:block; width:7px; height:7px; margin:0 auto 3px;
  border:solid currentColor; border-width:0 1.5px 1.5px 0; transform:rotate(45deg);
}
.source-lines :deep(.source-gutter button[aria-expanded=false]::before) { transform:rotate(-45deg); margin-bottom:0 }
.source-lines :deep(.concealed) { display:none }
.source-lines :deep(.collapsed::after) {
  content:"…"; color:var(--reading-accent); background:var(--reading-tint); border-radius:4px; margin-left:6px; padding:0 5px;
}
.source-lines :deep(.preview-search-mark) { color:var(--text-primary); background:var(--match) }
.source-lines :deep(.preview-search-current) { color:var(--reading-ink); background:var(--reading-fill) }
.source-lines::highlight(source-results) { color:var(--text-primary); background-color:var(--match) }
.source-lines::highlight(source-current) { color:var(--reading-ink); background-color:var(--reading-fill) }
</style>
