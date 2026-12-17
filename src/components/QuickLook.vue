<template>
  <dialog ref="dialog" class="quick-look" aria-label="快速预览" @keydown="key" @close="dismiss"
    @click.self="close">
    <section v-if="item">
      <header>
        <Eye :size="17" /><strong :title="item.entry?.path || item.title">{{ item.entry?.name || item.title }}</strong>
        <span v-if="line != null">第 {{ line + 1 }} 行</span>
        <button aria-label="关闭快速预览" title="关闭  Esc" @click="close"><X /></button>
      </header>
      <div v-if="status" class="look-status" role="status">{{ status }}</div>
      <div ref="body" class="look-body markdown-preview custom-scrollbar" tabindex="0"
        @click="act" @auxclick.prevent></div>
      <footer>
        <button :disabled="!index" aria-label="上一项" title="上一项  ↑" @click="step(-1)"><ChevronUp /></button>
        <span aria-live="polite">{{ index + 1 }} / {{ items.length }}</span>
        <button :disabled="index + 1 >= items.length" aria-label="下一项" title="下一项  ↓" @click="step(1)"><ChevronDown /></button>
        <span class="look-tip">↑ ↓ 切换　空格或 Esc 关闭</span>
        <button class="look-open" @click="open">打开 <CornerDownLeft /></button>
      </footer>
    </section>
  </dialog>
</template>

<script setup>
import { computed, ref, shallowRef, nextTick, watch, onBeforeUnmount } from 'vue'
import { ChevronUp, ChevronDown, Eye, X, CornerDownLeft } from '@lucide/vue'
import { parseDocument } from '../services/structure.js'
import { updatePreview } from '../services/renderer.js'
import { observeMedia } from '../services/previewMedia.js'
import { toggleCode, copyCode } from '../utils/codeBlock.js'

const props = defineProps({ catalog: Object, theme: String, files: Array })
const emit = defineEmits(['open'])
const items = shallowRef([])
const index = ref(0)
const item = computed(() => items.value[index.value])
const line = computed(() => item.value?.line ?? item.value?.lineIndex)
const dialog = ref(null), body = ref(null), status = ref('')

function show(list, at) {
  if (!list[at]) return
  items.value = list
  index.value = at
  dialog.value.showModal()
  nextTick(() => body.value?.focus())
}
function step(by) {
  if (items.value[index.value + by]) index.value += by
}
function close() {
  dialog.value.close()
}
function dismiss() {
  items.value = []
}
function open() {
  const selected = item.value
  close()
  emit('open', selected)
}
function key(e) {
  if (e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return
  if (['Enter',' '].includes(e.key) && e.target.closest('button')) return
  if (!['ArrowDown','ArrowUp','Enter',' '].includes(e.key)) return
  e.stopPropagation()
  e.preventDefault()
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') step(e.key === 'ArrowDown' ? 1 : -1)
  else if (!e.repeat) e.key === 'Enter' ? open() : close()
}
function act(e) {
  if (e.target.closest('a')) e.preventDefault()
  const button = e.target.closest('button')
  if (button?.dataset.codeAction) toggleCode(button)
  if (button?.classList.contains('copy-btn')) copyCode(button)
}

// Image URLs and pending diagrams belong to the rendered page, not an individual hit.
let current
function release() {
  if (!current) return
  current.dispose?.()
  current = null
}
function locate(view) {
  const area = body.value
  view.target?.classList.remove('look-target')
  view.target = null
  if (line.value == null) { area.scrollTop = 0; return }
  let lo = 0, hi = view.blocks.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (Number(view.blocks[mid].dataset.sourceLine) <= line.value) lo = mid + 1
    else hi = mid
  }
  const block = view.target = view.blocks[lo - 1]
  if (!block) { area.scrollTop = 0; return }
  block.classList.add('look-target')
  area.scrollTop += block.getBoundingClientRect().top - area.getBoundingClientRect().top - area.clientHeight / 4
}

watch([item, () => props.theme], async ([row, theme], _, cleanup) => {
  let active = true
  cleanup(() => { active = false })
  const key = row?.fileId || row?.entry
  const area = body.value
  if (!row || !current || current.key !== key || current.theme !== theme) {
    release()
    if (!row) return
    area.replaceChildren()
    status.value = '正在预览…'
  }
  try {
    const doc = row.fileId && props.files?.find(d => d.id === row.fileId)
    const text = doc ? doc.content : await props.catalog.read(row.entry)
    if (!active) return
    if (current?.text === text) return locate(current)
    release()
    area.replaceChildren()
    if (!text.trim()) { status.value = '空白文档'; return }
    const page = document.createElement('div')
    updatePreview(page, parseDocument(text))
    const view = current = { key, theme, text, blocks: Array.from(page.children) }
    area.append(page)
    status.value = ''
    await nextTick()
    if (view !== current) return
    locate(view)
    view.dispose = observeMedia(page, area, doc?.entry || row.entry, theme)
  } catch (error) {
    if (!active) return
    release()
    area.replaceChildren()
    status.value = error.message || '无法预览，请打开文件检查访问权限。'
  }
}, { flush: 'post' })
onBeforeUnmount(() => { release(); dialog.value?.close() })
defineExpose({ show })
</script>

<style scoped>
.quick-look {
  margin:auto; padding:0; width:min(850px,94vw); height:min(80vh,960px); max-height:96vh;
  color:var(--text-primary); background:var(--preview-bg); box-shadow:var(--dialog-shadow);
  border:1px solid var(--border-color-strong); border-radius:14px; overflow:hidden;
}
.quick-look::backdrop {background:var(--backdrop)}
section {display:flex;flex-direction:column;height:100%}
header,footer {display:flex;align-items:center;gap:10px;padding:9px 16px;background:var(--menu-bg);color:var(--text-secondary);font-size:13px;white-space:nowrap}
header {border-bottom:1px solid var(--border-color)}
header strong {flex:1;overflow:hidden;text-overflow:ellipsis;color:var(--text-primary);font-size:14px}
footer {border-top:1px solid var(--border-color)}
button {display:flex;align-items:center;justify-content:center;gap:8px;border-radius:7px;height:32px;min-width:32px}
button svg {width:16px;height:16px}
button:enabled:hover {background:var(--hover-bg-strong)}
button:disabled {opacity:.4}
.look-tip {margin-left:10px;color:var(--text-muted);font-size:12px}
.look-open {margin-left:auto;padding:0 14px;background:var(--brand-soft);color:var(--brand);font-weight:600}
.look-body {flex:1;min-height:0;overflow:auto;padding:20px clamp(22px,6vw,70px) 64px;overscroll-behavior:contain}
.look-body:focus {outline:none}
.look-status {position:absolute;inset:45% 16px auto;text-align:center;color:var(--text-secondary)}
.look-body :deep(.look-target) {outline:2px solid var(--warning-border);outline-offset:5px;border-radius:4px}
.look-body :deep(.mermaid-source svg) {max-width:100%;margin:auto}
.look-body :deep(a) {pointer-events:none}
@media(max-width:560px){.look-tip{display:none}}
</style>
