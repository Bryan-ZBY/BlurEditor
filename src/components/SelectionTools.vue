<template>
  <div v-if="picked" ref="bar" class="selection-tools" role="group" aria-label="选中文字操作"
    :style="position" @mousedown.prevent @keydown.space.stop @click.stop>
    <button v-for="item in primary" :key="item.id" type="button" :data-tip="item.hint || item.label"
      :aria-keyshortcuts="item.keys" @click="act(item.id)">
      <component :is="item.icon"/>{{item.label}}
    </button>
    <button v-if="more.length" type="button" aria-label="更多选区操作" :aria-expanded="!!anchor" @click="expand"><Ellipsis/></button>
  </div>
  <ActionMenu v-if="anchor" :anchor="anchor" :items="context ? actions : more"
    :label="context?'正文操作':'更多选区操作'" @choose="act" @close="dismiss"/>
</template>
<script setup>
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import {Copy, Pin, Pencil, Search, CodeXml, ListFilter, Ellipsis, Bookmark, MessageSquarePlus,
  BookOpenCheck, ExternalLink, Link2, FileText, Table2, Expand, Image, FolderOpen, GitCompare, FoldVertical,
  ZoomIn, Info, UnfoldHorizontal, ScanSearch, ClipboardCopy} from '@lucide/vue'
import ActionMenu from './ActionMenu.vue'
import {desktop} from '../services/disk.js'
import {linkTarget, localFileTarget} from '../services/sourceLinks.js'

const props=defineProps({ root:Object, guide:Boolean, full:Boolean, revision:String })
const emit=defineEmits(['action'])
const bar=ref(null), picked=shallowRef(null), position=ref({})
const anchor=shallowRef(null), context=shallowRef(null)
const actions=computed(()=>{
  const data=context.value || picked.value
  if (!data) return []
  const {text,block,link,image,editable,searchable,single}=data
  const list=[]
  function add(id,label,icon,keys,section=false,hint){list.push({id,label,icon,keys,section,hint})}
  if (text) add('copy','复制',Copy,'Control+C',false,'复制选中文字')
  if (image) {
    if (image.hasAttribute('src')) {
      add('image','放大图片',ZoomIn)
      add('copy-image','复制图片',Image)
    }
    if (image.dataset.local) {
      add('image-path','复制图片路径',Copy)
      if (desktop) add('reveal','在资源管理器中显示',FolderOpen)
    }
  }
  if (link) {
    add('open','打开链接',ExternalLink)
    if (desktop && localFileTarget(linkTarget(link))) {
      add('reveal-link', image?.dataset.local ? '在资源管理器中显示链接目标' : '在资源管理器中显示', FolderOpen)
    }
    add('url','复制链接',Link2)
    add('markdown-link','复制 Markdown 链接',FileText)
  }
  if (single && block.matches('.preview-table')) {
    add('table-copy','复制到 Excel',Table2)
    add('filter','筛选表格',ListFilter)
    add('expand','放大表格',Expand)
    if(props.full)add('wide',block.classList.contains('temporary-wide')?'恢复表宽':'临时铺开',UnfoldHorizontal)
  } else if (single && block.matches('.mermaid-source')) {
    add('code','复制图表源码',CodeXml)
    if (!props.guide) add('source','源码',FileText)
  } else if (single && block.matches('.code-block-wrapper')) {
    add('code','复制代码',CodeXml)
    if (!props.guide) add('source','源码',FileText)
    add('diff','对比代码',GitCompare)
  } else if (single && block.dataset.outlineId) {
    add('anchor','复制章节链接',Link2)
    add('section','复制整节',ClipboardCopy)
    const fold=block.querySelector('.heading-fold')
    if(fold)add('fold',fold.getAttribute('aria-expanded')==='false'?'展开本节':'折叠本节',FoldVertical)
  }
  if (!text && block) add('raw','复制本段 Markdown',FileText)
  if (!props.guide && block) add('pin','摘录',Pin)
  if (editable) add('edit','编辑',Pencil,'F2',false,'原地编辑本段')
  if (searchable) {
    add('find','查找',Search,'Control+F')
    add('slice','只看相关',ListFilter)
  }
  if (block && !props.guide && !list.some(a=>a.id==='source')) add('source','源码',CodeXml,undefined,false,'在源码中定位')
  if (block) {
    add('mark',block.hasAttribute('data-reading-mark')?'取消标记':'标记本段',Bookmark,'M',true)
    add('note','添加备注',MessageSquarePlus)
    if(props.full && !props.guide)add('compare','留在上方对读',BookOpenCheck)
  }
  if(context.value) {
    if(!searchable)add('find','查找当前文档',Search,'Control+F',true)
    add('peek','快速透视',ScanSearch)
    add('info','文档信息',Info)
  }
  return list
})
const primary=computed(()=>{
  const data=picked.value
  // Keep the excerpt shortcut next to the chapter actions for selected headings.
  const count=data?.block?.dataset.outlineId ? 5 : data?.special ? 4 : 6
  return actions.value.slice(0,count)
})
const more=computed(()=>actions.value.slice(primary.value.length))
function expand(e){
  const rect=e.currentTarget.getBoundingClientRect()
  anchor.value={x:rect.right-205,y:rect.bottom+5,origin:props.root}
}
function elements(start,end,block){
  const closest=(n,sel)=>(n.nodeType===1?n:n.parentElement)?.closest(sel)
  const shared=sel=>{
    const el=closest(start,sel)
    return el && el.contains(end)?el:null
  }
  const link=shared('a[href]'), image=shared('img')
  return {link,image,special:!!(link || image || block?.matches('.code-block-wrapper,.preview-table,[data-outline-id]'))}
}
function menu(event){
  if (event.target.closest('input,textarea,select') || document.querySelector('dialog[open]'))return
  event.preventDefault()
  reset()
  const sel=window.getSelection()
  const range=sel?.rangeCount && !sel.isCollapsed ? sel.getRangeAt(0):null
  const selected=range && blockAt(range.startContainer) && blockAt(range.endContainer) &&
    (event.clientX===0 || Array.from(range.getClientRects()).some(r=>r.left<=event.clientX && r.right>=event.clientX && r.top<=event.clientY && r.bottom>=event.clientY))
  const start=selected?range.startContainer:event.target,end=selected?range.endContainer:start
  const block=blockAt(start),single=!!block && block===blockAt(end)
  const text=selected?sel.toString():''
  context.value={block,single,text,line:Number(block?.dataset.sourceLine),...elements(start,end,block),
    editable:single && props.full && !props.guide && block.matches('p,h1,h2,h3,h4,h5,h6') && (!block.querySelector('img') || !!block.textContent.trim()),
    searchable:!!text.trim() && !text.includes('\n') && text.length<=512}
  const box=event.target.getBoundingClientRect()
  anchor.value={x:event.clientX || box.left+12,y:event.clientY || box.top+12,origin:props.root}
}
let dragging=false, frame=0

function dismiss() {
  cancelAnimationFrame(frame)
  frame=0
  picked.value=context.value=anchor.value=null
}
function blockAt(node) {
  while (node && node.parentNode!==props.root) node=node.parentNode
  return node?.hasAttribute?.('data-source-line') ? node : null
}
async function show() {
  frame=0
  const root=props.root, selection=window.getSelection()
  if (anchor.value) return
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
  picked.value={ text, block,single:block===end,...elements(range.startContainer,range.endContainer,block), line:Number(block.dataset.sourceLine), editable,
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
  if (anchor.value || dragging || bar.value?.contains(document.activeElement)) return
  if (!frame) frame=requestAnimationFrame(show)
}
function down(event) {
  if (event.target.closest('.action-menu') || bar.value?.contains(event.target)) return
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
  if (anchor.value || !bar.value || event.isComposing) return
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
  const value=context.value || picked.value
  if(value && (!value.block || props.root?.contains(value.block))) emit('action',action,value)
  dismiss()
}
watch(()=>[props.revision,props.full],reset)
watch(()=>props.root,(root,_,cleanup)=>{
  if (!root) return
  const stop=new AbortController()
  const opts={signal:stop.signal}
  root.addEventListener('contextmenu',menu,opts)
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
