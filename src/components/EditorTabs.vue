<template>
  <div class="editor-tabs" :class="{ 'is-dark': isDark }">
    <div ref="scroll" class="tabs-scroll" role="tablist" @dblclick.self="emit('new-document')">
      <div
        v-for="(tab, index) in tabs"
        :key="tab.fileId"
        role="tab"
        :aria-label="tab.fileName"
        :aria-selected="activeTabId === tab.fileId" :data-tip="activeTabId === tab.fileId ? tab.path || tab.fileName : null"
        @pointerover="preview(tab,$event)" @pointerleave="hideCard" @pointerdown="hideCard"
        @focus.self="preview(tab,$event)" @focusout="hideCard" @keydown.esc="hideCard"
        tabindex="0"
        @keydown.enter.self="setActiveTab(tab.fileId)"
        @keydown.self="navigate($event, index)"
        class="tab-item"
        :class="{
          active: activeTabId === tab.fileId,
          dirty: isTabDirty(tab.fileId),
          pinned: tab.isPinned,
        }"
        @click="setActiveTab(tab.fileId)" @auxclick.middle.prevent="closeTab(tab.fileId)"
        @dblclick="emit('togglePinTab', tab.fileId)"
        @contextmenu.prevent="showContextMenu(tab, index, $event)"
        draggable="true"
        @dragstart="handleDragStart(index, $event)"
        @dragover.prevent="handleDragOver(index, $event)"
        @drop="handleDrop(index, $event)"
        @dragend="handleDragEnd"
      >
        <Pin v-if="tab.isPinned" class="tab-icon" />
        <FileText v-else class="tab-icon" />
        <span class="tab-title">{{ tab.fileName }}</span>
        <span v-if="isTabDirty(tab.fileId)" class="tab-dirty" data-tip="未保存"></span>
        <button
          class="tab-close"
          :aria-label="'关闭 '+tab.fileName"
          @click.stop="closeTab(tab.fileId)"
          data-tip="关闭"
        >
          <X />
        </button>
      </div>
      <button class="add-tab" aria-label="新建标签页" v-tip aria-keyshortcuts="Control+N" @click="emit('new-document')"><Plus :size="16"/></button>
    </div>
    <slot/>
    <ActionMenu v-if="menu" :anchor="menu" :items="options" label="标签操作" :heading="menu.tab.fileName"
      @choose="run" @close="menu=null"/>
    <Teleport to="body">
      <aside v-if="card" class="tab-preview" role="tooltip" :style="card.style">
        <strong>{{card.tab.fileName}}</strong>
        <small v-if="card.tab.path">{{card.tab.path}}</small>
        <p>{{card.text}}</p>
        <div>{{card.section}} <b>{{card.progress}}%</b></div>
        <progress max="100" :value="card.progress"/>
      </aside>
    </Teleport>
  </div>
</template>

<script setup>
import ActionMenu from './ActionMenu.vue'
import { Columns2, ClipboardCopy, CopyX, FileText, PanelLeftClose, PanelRightClose, PanelsTopLeft, Pin, PinOff, Plus, X } from '@lucide/vue'
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'

const props = defineProps({
  tabs: { type: Array, default: () => [] },
  activeTabId: { type: String, default: null },
  isDark: { type: Boolean, default: false },
  documents:Array,
  dirty: { type: Array, default: () => [] }
})

const emit = defineEmits([
  'compare','drag-tab','notify','new-document',
  'closeTab',
  'setActiveTab',
  'closeOtherTabs',
  'closeLeftTabs',
  'closeRightTabs',
  'closeAllTabs',
  'moveTab',
  'togglePinTab'
])

const menu=ref(null),card=ref(null)
let timer
function hideCard(){
  clearTimeout(timer)
  card.value=null
}
function preview(tab,e){
  hideCard()
  if(e.pointerType==='touch' || e.buttons || menu.value || tab.fileId===props.activeTabId ||
     e.target.closest('button,.tab-dirty') || (e.type==='focus'&&!e.target.matches(':focus-visible')))return
  const el=e.currentTarget
  timer=setTimeout(()=>{
    const doc=props.documents.find(d=>d.id===tab.fileId)
    if(!doc || !el.isConnected || menu.value || tab.fileId===props.activeTabId)return
    const pos=doc.position, rect=el.getBoundingClientRect()
    const text=doc.content.slice(0,600).replace(/^#+ .*$/gm,'').replace(/\s+/g,' ').trim().slice(0,120)
    card.value={tab,text:text || '暂无正文',progress:Math.round((pos?.ratio || 0)*100),
      section:pos?.section || '文档开头',style:{left:Math.max(8,Math.min(rect.left,innerWidth-312))+'px',top:rect.bottom+7+'px'}}
  },300)
}
const options=computed(()=>{
  const {tab,index}=menu.value
  return [
    {id:'compare',icon:Columns2,label:'在右侧对读',disabled:tab.fileId===props.activeTabId},
    {id:'togglePinTab',icon:tab.isPinned?PinOff:Pin,label:tab.isPinned?'取消固定':'固定标签'},
    {id:'path',icon:ClipboardCopy,label:tab.path?'复制路径':'复制文件名'},
    {id:'closeTab',icon:X,label:'关闭',section:true,keys:'Ctrl+W'},
    {id:'closeOtherTabs',icon:PanelsTopLeft,label:'关闭其他',disabled:!props.tabs.some((t,i)=>i!==index&&!t.isPinned)},
    {id:'closeLeftTabs',icon:PanelLeftClose,label:'关闭左侧',disabled:!props.tabs.slice(0,index).some(t=>!t.isPinned)},
    {id:'closeRightTabs',icon:PanelRightClose,label:'关闭右侧',disabled:!props.tabs.slice(index+1).some(t=>!t.isPinned)},
    {id:'closeAllTabs',icon:CopyX,label:props.tabs.some(t=>t.isPinned)?'关闭未固定标签':'全部关闭',disabled:props.tabs.every(t=>t.isPinned)}
  ]
})
async function run(id){
  const tab=menu.value.tab
  if(id!=='path')return emit(id,tab.fileId)
  try{
    await navigator.clipboard.writeText(tab.path || tab.fileName)
    emit('notify','已复制','success')
  }catch{emit('notify','复制失败','error')}
}
const scroll = ref(null)
watch(
  () => props.activeTabId,
  () =>
    nextTick(() => {
      scroll.value?.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }),
  { immediate: true }
)
function navigate(event, index) {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const count = props.tabs.length
  const target = { Home: 0, End: count - 1, ArrowLeft: (index + count - 1) % count, ArrowRight: (index + 1) % count }[event.key]
  if (target == null) return
  event.preventDefault()
  setActiveTab(props.tabs[target].fileId)
  scroll.value.children[target].focus()
}
function isTabDirty(fileId) {
  return props.dirty.includes(fileId)
}

function closeTab(fileId) {
  emit('closeTab', fileId)
}

function setActiveTab(fileId) {
  emit('setActiveTab', fileId)
}

function showContextMenu(tab, index, event) {
  hideCard()
  const rect=event.currentTarget.getBoundingClientRect()
  menu.value={tab,index,x:event.clientX||rect.left,y:event.clientY||rect.bottom,origin:event.currentTarget}
}

let dragIndex = -1

function handleDragStart(index, event) {
  hideCard()
  dragIndex = index
  const id=props.tabs[index].fileId
  event.dataTransfer.setData('application/x-mdviewer-tab',id)
  emit('drag-tab',id)
  event.dataTransfer.effectAllowed = 'move'
  // 添加拖拽时的视觉反馈
  const tab = event.target
  tab.style.opacity = '0.5'
  setTimeout(() => {
    tab.style.opacity = ''
  }, 0)
}

function handleDragOver(index, event) {
  event.dataTransfer.dropEffect = 'move'
}

function handleDrop(index, event) {
  if (dragIndex !== -1 && dragIndex !== index) {
    emit('moveTab', dragIndex, index)
  }
  dragIndex = -1
}

function handleDragEnd() {
  emit('drag-tab',null)
  dragIndex = -1
}

watch(()=>props.activeTabId,hideCard)
onMounted(()=>{
  window.addEventListener('blur',hideCard)
  window.addEventListener('resize',hideCard)
  scroll.value.addEventListener('scroll',hideCard)
})
onBeforeUnmount(()=>{
  hideCard()
  window.removeEventListener('blur',hideCard)
  window.removeEventListener('resize',hideCard)
})

defineExpose({ isTabDirty })
</script>

<style scoped>
.editor-tabs {
  display: flex;
  align-items: stretch;
  background: var(--tabs-bg);
  border-bottom: 1px solid var(--tabs-border);
  overflow: hidden;
  height: 38px;
  flex-shrink: 0;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.tabs-scroll {
  display: flex;
  align-items: center;
  padding: 4px 8px;
  gap: 4px;
  overflow-x: auto;
  overflow-y: hidden;
  flex: 1;
  scrollbar-width: none;
}

.tabs-scroll::-webkit-scrollbar {
  display: none;
}

/* 标签项 - 精致设计 */
.tab-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0 0.875rem;
  height: 100%;
  min-width: 120px;
  max-width: 200px;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
  transition: color .14s, background-color .14s, border-color .14s;
  position: relative;
  background: var(--tab-bg);
  color: var(--tab-text);
  user-select: none;
  font-size: 0.8125rem;
}

.add-tab {
  display:grid;
  place-items:center;
  flex:none;
  width:30px;
  height:30px;
  border-radius:7px;
  color:var(--text-muted);
}
.add-tab:hover, .tab-item:hover {
  background: var(--tab-hover-bg);
  color: var(--tab-active-text);
}

.tab-item.active {
  background: var(--tab-active-bg);
  border-color: var(--border-color);
  color: var(--text-primary);
  box-shadow: inset 0 -2px var(--reading-accent);
}
.tab-item.active .tab-icon { color:var(--reading-accent) }

.tab-item.renaming {
  user-select: text;
}

.tab-item[draggable="true"] {
  cursor: grab;
}

.tab-item[draggable="true"]:active {
  cursor: grabbing;
}

.tab-icon {
  width: 0.9rem;
  height: 0.9rem;
  flex-shrink: 0;
  opacity: 0.6;
  transition: opacity 0.15s ease;
}

.tab-item:hover .tab-icon,
.tab-item.active .tab-icon {
  opacity: 1;
}

.tab-title {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}

.tab-title-input {
  flex: 1;
  font-size: 0.8125rem;
  border: 1px solid var(--accent-indigo);
  border-radius: 4px;
  padding: 2px 6px;
  outline: none;
  background: var(--editor-bg);
  color: var(--tab-active-text);
  box-shadow: 0 0 0 3px var(--accent-glow);
}

.tab-title-input.duplicate {
  border-color: var(--danger-border);
  color: var(--danger);
  box-shadow: 0 0 0 3px var(--danger-bg);
}

/* The dot and close button share a slot without shifting the title. */
.tab-dirty {
  position:absolute;
  right:calc(.875rem + 6px);
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--reading-accent);
}
.pinned .tab-dirty {right:16px}
.tab-item:is(:hover,:focus-within) .tab-dirty {visibility:hidden}
.tab-item.dirty:not(:hover,:focus-within) .tab-close {opacity:0}

/* 关闭按钮 - 精致动画 */
.tab-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 0.375rem;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  opacity: 0;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  flex-shrink: 0;
  position: relative;
  overflow: hidden;
}

.tab-close::after {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--hover-bg);
  border-radius: inherit;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.tab-item.active .tab-close,
.tab-item:focus-within .tab-close,
.tab-item:hover .tab-close {
  opacity: 0.6;
}

.tab-close:hover {
  opacity: 1 !important;
  color: var(--danger);
}

.tab-close:hover::after {
  opacity: 1;
}

.tab-close:active {
  transform: scale(0.9);
}

.tab-close svg {
  width: 0.875rem;
  height: 0.875rem;
  position: relative;
  z-index: 1;
}

.tab-item.pinned {
  min-width: auto;
}

.tab-item.pinned .tab-title {
  display: none;
}

.tab-preview{position:fixed;pointer-events:none;z-index:10010;width:min(304px,100vw - 16px);padding:14px;border:1px solid var(--border-color);border-radius:12px;background:var(--menu-bg);box-shadow:var(--dialog-shadow);color:var(--text-primary);font:13px/1.6 var(--font-family-ui);overflow-wrap:anywhere}
.tab-preview small,.tab-preview strong{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tab-preview p{margin:9px 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;color:var(--text-secondary)}
.tab-preview div{display:flex;justify-content:space-between;gap:8px;color:var(--reading-accent)}
.tab-preview progress{display:block;width:100%;height:4px;margin-top:7px;accent-color:var(--reading-accent)}
</style>
