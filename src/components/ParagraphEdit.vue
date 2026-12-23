<template>
  <div v-if="position && !edit" class="block-tools" :class="{compact:position['--grip']}" :style="position"
    @keydown.space.stop @click.alt.capture.prevent.stop="emit('mark',target)">
    <button aria-label="标记本段" aria-keyshortcuts="M" @mousedown.prevent @click="act('mark')"><Bookmark :size="14"/></button>
    <button aria-label="添加备注" @mousedown.prevent @click="act('note')"><MessageSquarePlus :size="14"/></button>
    <button aria-label="复制本段 Markdown" @mousedown.prevent @click="act('raw')"><Copy :size="14"/></button>
    <button type="button" data-tip="固定到摘录" aria-label="固定到摘录"
      @mousedown.prevent @click="pin" @keydown.space.stop><Pin :size="14" /></button>
    <button type="button" data-tip="留在上方对读" aria-label="留在上方对读"
      @mousedown.prevent @click="compare" @keydown.space.stop><BookOpenCheck :size="14"/></button>
    <button v-if="canEdit" type="button" class="paragraph-pencil"
      aria-keyshortcuts="F2" aria-label="原地编辑" @click="start(target)" @keydown.space.stop>
      <Pencil :size="14" />
    </button>
  </div>
  <dialog v-if="edit" ref="panel" class="paragraph-edit" aria-label="原地编辑"
    @cancel.prevent="cancel" @keydown="onKey" @paste.stop @click.stop @keyup.stop>
    <textarea ref="input" v-model="draft" class="custom-scrollbar" aria-label="本段 Markdown"
      :style="{fontSize: size+'px'}" spellcheck="false" @input="fit" />
    <div class="edit-actions">
      <span v-if="stale" role="alert">原文已变化，请复制草稿后重新编辑</span>
      <span v-else>第 {{ edit.line+1 }} 行 <small> · Markdown</small></span>
      <button data-tip="取消  Esc" @click="cancel">取消</button>
      <button class="apply" :disabled="stale" @click="apply"><Check :size="15"/>应用 <small>Ctrl ↵</small></button>
    </div>
  </dialog>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Bookmark, MessageSquarePlus, Copy, BookOpenCheck, Check, Pencil, Pin } from '@lucide/vue'
import { quoteSelection } from '../services/reading.js'
import { uniqueSelection } from '../services/lines.js'

const props = defineProps({ root: Object, model: Object, source: String, content: String, size: String })
const emit = defineEmits(['apply','pin','compare','mark','action'])
const target = shallowRef(null), position = ref(null), edit = shallowRef(null)
const input = ref(null), panel = ref(null), draft = ref('')
const stale = computed(() => !!edit.value && props.content !== edit.value.original)
const dirty = computed(() => !!edit.value && draft.value !== edit.value.raw)
const blockSelector = 'p[data-offset],:is(h1,h2,h3,h4,h5,h6)[data-offset]'
const canEdit = computed(() => target.value?.matches(blockSelector) &&
  (!target.value.querySelector('img') || target.value.textContent.trim()))

function act(action){
  const block=target.value
  if(block)emit('action',action,{block,line:Number(block.dataset.sourceLine)})
  clear()
}
function compare() {
  if (target.value && props.source===props.content) emit('compare', Number(target.value.dataset.offset))
  clear()
}
function pin() {
  const block = props.model.blocks.find(b => b.offset === Number(target.value?.dataset.offset))
  if (!block || props.source !== props.content) return
  const selection = window.getSelection()
  if (!selection.isCollapsed && props.root.contains(selection.anchorNode) &&
      props.root.contains(selection.focusNode) && selection.containsNode(target.value, true)) {
    const line = selection.getRangeAt(0).startContainer.parentElement?.closest('[data-source-line]')?.dataset.sourceLine
    const quote = quoteSelection(selection.toString())
    emit('pin', quote, Number(line ?? block.line), 'selection')
  } else emit('pin', block.token.raw.trimEnd(), block.line)
  clear()
}

function clear() {
  position.value = target.value = null
}
function place(node) {
  const r = node.getBoundingClientRect(), box = props.root.getBoundingClientRect()
  if (r.top >= box.bottom || r.bottom <= box.top) return clear()
  target.value = node
  const fold = node.querySelector(':scope > .heading-fold')
  const foldRect = fold?.getBoundingClientRect()
  const gutter = (foldRect || r).left - box.left
  const width = canEdit.value ? 182 : 152
  // Keep the hit area in the margin until the user reaches the grip.
  // A heading needs its margin for the chevron, so place the grip above it.
  if (gutter < 94 || box.height < width) {
    const above = r.top - box.top - 28
    const top = fold ? (above >= 0 ? above : r.bottom - box.top) : r.top - box.top
    position.value = {
      '--grip': Math.max(16, Math.min(26, r.left - box.left))+'px',
      top: Math.max(0, Math.min(box.height - 28, top)) + 'px',
      left:Math.max(0,gutter-28)+'px'
    }
    return
  }
  // Keep the buttons in a short grid so an invisible strip never covers
  // the folding arrow of the next heading.
  const columns=Math.min(canEdit.value?6:5,Math.floor((gutter-2)/30))
  const rows=Math.ceil((canEdit.value?6:5)/columns)
  const height=rows*30-2
  const top=r.top-box.top
  position.value={
    top: Math.max(0,Math.min(box.height-height,top-(rows>1?height-28:0)))+'px',
    left: Math.max(0,gutter-(columns*30+2))+'px',
    display:'grid',gridTemplateColumns:'repeat('+columns+',28px)'
  }
}
function track() {
  if (target.value?.matches(':hover')) place(target.value)
  else clear()
}
function hover(e) {
  if (!props.root || edit.value || e.target.closest('.block-tools')) return
  if (e.buttons || e.pointerType==='touch') return clear()
  const node = e.target.closest('[data-offset]')
  if (e.target.closest('.heading-fold') && target.value !== node) return clear()
  if (!node || node.parentElement !== props.root) {
    if (target.value && e.target === props.root) {
      const rect = target.value.getBoundingClientRect()
      if (e.clientY >= rect.top && e.clientY <= rect.bottom && e.clientX <= rect.left) return
    }
    return clear()
  }
  if (target.value !== node) place(node)
}

function start(node, selectedText = '') {
  if (!node || !node.isConnected || edit.value || props.source !== props.content) return
  const offset = Number(node.dataset.offset)
  const block = props.model.blocks.find(b => b.offset === offset)
  if (!block || !['heading','paragraph'].includes(block.token.type)) return
  const raw = block.token.raw.replace(/\n+$/, '')
  if (!props.content.startsWith(raw, offset)) return
  draft.value = raw
  edit.value = { node, offset, raw, original: props.content, line: block.line }
  clear()
  nextTick(() => {
    if (!panel.value) return
    panel.value.showModal()
    node.style.visibility = 'hidden'
    fit()
    input.value.focus({ preventScroll: true })
    const selection = uniqueSelection(raw, selectedText)
    input.value.setSelectionRange(selection?.start ?? 0, selection?.end ?? 0)
  })
}
function startAtSelection() {
  const selected = window.getSelection()?.anchorNode
  const node = (selected?.parentElement)?.closest(blockSelector)
  const root = props.root
  if (!root) return
  const box = root.getBoundingClientRect()
  const visible = el => {
    const r = el.getBoundingClientRect()
    return r.bottom > box.top && r.top < box.bottom
  }
  const first = () => Array.from(root.children).find(el => el.matches(blockSelector) && visible(el))
  if (node?.parentElement === root && visible(node)) start(node, window.getSelection().toString())
  else start(canEdit.value ? target.value : first())
}

function fit() {
  const area = input.value, dialog = panel.value
  if (!area || !dialog || !edit.value) return
  const { node } = edit.value
  const rect = node.getBoundingClientRect()
  const box = props.root.getBoundingClientRect()
  dialog.style.width = Math.min(innerWidth - 24, Math.max(300, rect.width + 26)) + 'px'
  area.style.height = 'auto'
  area.style.height = Math.min(Math.max(58, area.scrollHeight + 2), Math.max(88, box.height * .62)) + 'px'
  node.style.minHeight = dialog.offsetHeight + 'px'
  dialog.style.left = Math.max(12, Math.min(rect.left - 13, innerWidth - dialog.offsetWidth - 12)) + 'px'
  dialog.style.top = Math.max(8, box.top, Math.min(rect.top - 9, box.bottom - dialog.offsetHeight - 8)) + 'px'
}
function restore() {
  if (!edit.value) return
  edit.value.node.style.removeProperty('visibility')
  edit.value.node.style.removeProperty('min-height')
  panel.value?.close()
}
function cancel() {
  restore()
  edit.value = null
  props.root?.focus({ preventScroll: true })
}
function apply() {
  if (stale.value || !edit.value) return
  const { original, offset, raw } = edit.value
  const next = original.slice(0, offset) + draft.value + original.slice(offset + raw.length)
  cancel()
  if (next !== original) emit('apply', next)
}
function onKey(e) {
  if (e.isComposing) return
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.stopPropagation()
    e.preventDefault()
    apply()
  }
}
watch(() => props.root, (root, _, cleanup) => {
  if (!root) return
  const host = root.parentElement
  const observer = new ResizeObserver(() => {
    if (edit.value) fit()
    else track()
  })
  observer.observe(root)
  host.addEventListener('pointermove', hover)
  host.addEventListener('pointerleave', clear)
  root.addEventListener('scroll', track)
  window.addEventListener('resize', fit)
  cleanup(() => {
    observer.disconnect()
    host.removeEventListener('pointermove', hover)
    host.removeEventListener('pointerleave', clear)
    root.removeEventListener('scroll', track)
    window.removeEventListener('resize', fit)
  })
}, { immediate: true })
watch(() => props.source, clear)
watch(dirty, (changed, _, cleanup) => {
  if (!changed) return
  function warn(e) {
    e.preventDefault()
    e.returnValue = ''
  }
  window.addEventListener('beforeunload', warn)
  cleanup(() => window.removeEventListener('beforeunload', warn))
})
onBeforeUnmount(restore)
defineExpose({ start, startAtSelection, dirty })
</script>

<style scoped>
.block-tools {position:absolute;z-index:3;display:flex;gap:2px}
@media (hover:hover) and (pointer:fine) {
  .block-tools:not(:hover,:focus-within) button {opacity:0}
  .block-tools:not(:hover,:focus-within)::before {
    content:'⋮';position:absolute;top:0;right:0;width:26px;line-height:28px;
    top:auto;bottom:0;text-align:center;color:var(--text-muted);font-size:18px;pointer-events:none
  }
  .block-tools.compact [aria-label="固定到摘录"]{order:-1;pointer-events:auto}
  .block-tools.compact:not(:hover,:focus-within){pointer-events:none}
  .block-tools.compact:not(:hover,:focus-within)::before{pointer-events:none;left:0;right:auto;width:var(--grip)}
}
.block-tools button {
  display:grid;place-items:center;width:28px;height:28px;
  border-radius:7px;color:var(--text-secondary);background:var(--menu-bg);
  border:1px solid var(--border-color);cursor:pointer;
}
.block-tools button:hover {color:var(--brand);background:var(--brand-soft)}
.paragraph-edit {
  margin:0;padding:0;max-width:none;color:var(--text-primary);background:var(--preview-bg);
  box-shadow:var(--dialog-shadow);border:1px solid var(--accent-line);border-radius:10px;
}
.paragraph-edit::backdrop {background:color-mix(in srgb,var(--editor-bg) 14%,transparent)}
textarea {
  display:block;width:100%;resize:none;border:0;padding:8px 12px;background:transparent;
  font:16px/1.75 Consolas,monospace;color:inherit;outline:0;tab-size:2;
}
.edit-actions {display:flex;align-items:center;gap:8px;padding:6px 10px;background:var(--menu-bg);font:13px/1.5 var(--font-family-ui);color:var(--text-secondary)}
.edit-actions span {margin-right:auto;font-size:12px}
.edit-actions [role="alert"] {color:var(--warning)}
.edit-actions button {display:flex;gap:6px;align-items:center;white-space:nowrap;border-radius:6px;padding:5px 10px}
.edit-actions button:hover {background:var(--hover-bg-strong)}
.edit-actions .apply {background:var(--brand-soft);color:var(--brand);font-weight:600}
.edit-actions button:disabled {opacity:.5}
@media(max-width:600px){.edit-actions small{display:none}}
</style>
