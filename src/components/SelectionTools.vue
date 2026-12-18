<template>
  <div v-if="picked" ref="bar" class="selection-tools" role="group" aria-label="选中文字操作"
    :style="position" @mousedown.prevent @keydown.space.stop @click.stop>
    <button type="button" title="复制选中文字" @click="copy"><Copy/>复制</button>
    <button v-if="!guide" type="button" title="将选中文字固定为摘录" @click="act('pin')"><Pin/>摘录</button>
    <button v-if="picked.editable" type="button" title="原地编辑本段  F2" @click="act('edit')"><Pencil/>编辑</button>
    <button v-if="picked.searchable" type="button" title="在当前文档中查找" @click="act('find')"><Search/>查找</button>
    <button v-if="picked.searchable" type="button" title="仅显示命中内容与上下文" @click="act('slice')"><ListFilter/>只看相关</button>
    <button v-if="!guide" type="button" title="在源码中定位" @click="act('source')"><CodeXml/>源码</button>
  </div>
</template>
<script setup>
import { nextTick, ref, shallowRef, watch } from 'vue'
import { Copy, Pin, Pencil, Search, CodeXml, ListFilter } from '@lucide/vue'

const props=defineProps({ root:Object, guide:Boolean, full:Boolean, revision:String })
const emit=defineEmits(['action','notify'])
const bar=ref(null), picked=shallowRef(null), position=ref({})
let dragging=false, frame=0

function dismiss() {
  cancelAnimationFrame(frame)
  frame=0
  picked.value=null
}
function blockAt(node) {
  while (node && node.parentNode!==props.root) node=node.parentNode
  return node?.hasAttribute?.('data-source-line') ? node : null
}
async function show() {
  frame=0
  const root=props.root, selection=window.getSelection()
  if (!root || dragging || !selection?.rangeCount || selection.isCollapsed ||
      document.querySelector('dialog[open]')) return dismiss()
  const range=selection.getRangeAt(0)
  const block=blockAt(range.startContainer), end=blockAt(range.endContainer)
  if (!block || !end || selection.anchorNode?.parentElement?.closest('button,.mermaid-wrapper,input')) return dismiss()
  const text=selection.toString()
  if (!text.trim()) return dismiss()
  const bounds=root.getBoundingClientRect()
  const rect=range.getBoundingClientRect()
  if (rect.bottom<bounds.top || rect.top>bounds.bottom || !rect.height) return dismiss()
  const editable=props.full && !props.guide && block===end && block.matches('p,h1,h2,h3,h4,h5,h6')
  picked.value={ text, block, line:Number(block.dataset.sourceLine), editable,
    searchable:!text.includes('\n') && text.length<=512 }
  position.value={visibility:'hidden',maxWidth:Math.max(0,bounds.width-16)+'px'}
  await nextTick()
  if (!bar.value) return
  const {width,height}=bar.value.getBoundingClientRect()
  const x=(rect.left+rect.right-width)/2-bounds.left
  const above=rect.top-bounds.top-height-8
  const y=above>=6 ? above : rect.bottom-bounds.top+8
  position.value={maxWidth:Math.max(0,bounds.width-16)+'px',
    left:Math.max(8,Math.min(x,bounds.width-width-8))+'px',
    top:Math.max(6,Math.min(y,bounds.height-height-6))+'px'}
}
function schedule() {
  if (dragging || bar.value?.contains(document.activeElement)) return
  if (!frame) frame=requestAnimationFrame(show)
}
function down(event) {
  if (bar.value?.contains(event.target)) return
  dragging=!!props.root?.contains(event.target)
  dismiss()
}
function up() {
  if (!dragging) return
  dragging=false
  schedule()
}
function reset() { dragging=false; dismiss() }
function key(event) {
  if (!bar.value || event.isComposing) return
  if (event.altKey && event.key==='F10') {
    event.preventDefault()
    bar.value.querySelector('button')?.focus({preventScroll:true})
  } else if (event.key==='Escape' && !document.querySelector('dialog[open]')) {
    if (bar.value.contains(event.target)) {
      props.root.focus({preventScroll:true})
      event.stopPropagation()
      event.preventDefault()
    }
    dismiss()
  }
}
function act(action) {
  const value=picked.value
  if (value && props.root?.contains(value.block)) emit('action',action,value)
  dismiss()
}
async function copy() {
  const text=picked.value.text
  dismiss()
  try {
    await navigator.clipboard.writeText(text)
    emit('notify','已复制选中文字','success')
  } catch { emit('notify','复制失败，请使用 Ctrl+C','error') }
}
watch(()=>[props.revision,props.full],reset)
watch(()=>props.root,(root,_,cleanup)=>{
  if (!root) return
  const stop=new AbortController()
  const opts={signal:stop.signal}
  document.addEventListener('selectionchange',schedule,opts)
  document.addEventListener('pointerdown',down,{...opts,capture:true})
  document.addEventListener('pointerup',up,opts)
  document.addEventListener('pointercancel',reset,opts)
  document.addEventListener('keydown',key,{...opts,capture:true})
  root.addEventListener('scroll',dismiss,{...opts,capture:true})
  window.addEventListener('blur',reset,opts)
  const resize=new ResizeObserver(dismiss)
  resize.observe(root)
  cleanup(()=>{stop.abort(); resize.disconnect(); reset()})
},{immediate:true})
</script>
<style scoped>
.selection-tools{position:absolute;z-index:6;display:flex;flex-wrap:wrap;align-items:center;gap:2px;padding:4px;
  border:1px solid var(--border-color-strong);border-radius:11px;background:var(--menu-bg);color:var(--text-primary);
  box-shadow:var(--dialog-shadow);font:13px/1.4 var(--font-family-ui);user-select:none}
button{display:inline-flex;align-items:center;gap:5px;padding:7px 9px;border-radius:7px;white-space:nowrap}
button:hover,button:focus-visible{background:var(--reading-tint);color:var(--reading-accent)}
button svg{width:15px;height:15px;color:var(--reading-accent)}
@media(pointer:coarse){button{min-height:44px}}
</style>
