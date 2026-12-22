<template>
  <div class="editor-tabs" :class="{ 'is-dark': isDark }">
    <div ref="scroll" class="tabs-scroll" role="tablist" @dblclick.self="emit('new-document')">
      <div
        v-for="(tab, index) in tabs"
        :key="tab.fileId"
        role="tab"
        :aria-label="tab.fileName"
        :aria-selected="activeTabId === tab.fileId"
        :title="tab.path || tab.fileName"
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
        <span v-if="isTabDirty(tab.fileId)" class="tab-dirty" title="未保存"></span>
        <button
          class="tab-close"
          :aria-label="'关闭 '+tab.fileName"
          @click.stop="closeTab(tab.fileId)"
          title="关闭"
        >
          <X />
        </button>
      </div>
      <button class="add-tab" aria-label="新建标签页" v-tip aria-keyshortcuts="Control+N" @click="emit('new-document')"><Plus :size="16"/></button>
    </div>
    <slot/>
    <Teleport to="body">
      <Transition name="context">
        <div v-if="contextMenu.visible" class="context-menu" :class="{ 'is-dark': isDark }" :style="contextMenuStyle">
          <div class="context-menu-item" @click="handleCloseTab">
            <X />
            <span>关闭</span>
            <span class="shortcut">Ctrl+W</span>
          </div>
          <div class="context-menu-item" @click="handleCloseOthers">
            <PanelsTopLeft />
            <span>关闭其他</span>
          </div>
          <div class="context-menu-item" @click="handleCloseLeft">
            <PanelLeftClose />
            <span>关闭左侧</span>
          </div>
          <div class="context-menu-item" @click="handleCloseRight">
            <PanelRightClose />
            <span>关闭右侧</span>
          </div>
          <div class="context-menu-divider"></div>
          <div class="context-menu-item" @click="handleCloseAll">
            <CopyX />
            <span>{{ tabs.some(tab=>tab.isPinned) ? '关闭未固定标签' : '全部关闭' }}</span>
          </div>
          <div class="context-menu-divider"></div>
          <div class="context-menu-item" @click="handleTogglePin">
            <PinOff v-if="contextMenu.tab?.isPinned" />
            <Pin v-else />
            <span>{{ contextMenu.tab?.isPinned ? '取消固定' : '固定标签' }}</span>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { CopyX, FileText, PanelLeftClose, PanelRightClose, PanelsTopLeft, Pin, PinOff, Plus, X } from '@lucide/vue'
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'

const props = defineProps({
  tabs: { type: Array, default: () => [] },
  activeTabId: { type: String, default: null },
  isDark: { type: Boolean, default: false },
  dirty: { type: Array, default: () => [] }
})

const emit = defineEmits([
  'new-document',
  'closeTab',
  'setActiveTab',
  'closeOtherTabs',
  'closeLeftTabs',
  'closeRightTabs',
  'closeAllTabs',
  'moveTab',
  'togglePinTab'
])

const contextMenu = ref({
  visible: false,
  x: 0,
  y: 0,
  tab: null,
  index: -1
})

const CONTEXT_MENU_WIDTH = 190
const CONTEXT_MENU_HEIGHT = 280

const contextMenuStyle = computed(() => {
  let left = contextMenu.value.x
  let top = contextMenu.value.y

  const windowWidth = window.innerWidth
  const windowHeight = window.innerHeight

  if (left + CONTEXT_MENU_WIDTH > windowWidth) {
    left = windowWidth - CONTEXT_MENU_WIDTH - 8
  }

  if (top + CONTEXT_MENU_HEIGHT > windowHeight) {
    top = windowHeight - CONTEXT_MENU_HEIGHT - 8
  }

  left = Math.max(8, left)
  top = Math.max(8, top)

  return {
    left: left + 'px',
    top: top + 'px'
  }
})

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
  contextMenu.value = {
    visible: true,
    x: event.clientX,
    y: event.clientY,
    tab,
    index
  }
}

function hideContextMenu() {
  contextMenu.value.visible = false
}

function handleCloseTab() {
  if (contextMenu.value.tab) {
    emit('closeTab', contextMenu.value.tab.fileId)
  }
  hideContextMenu()
}

function handleCloseOthers() {
  if (contextMenu.value.tab) {
    emit('closeOtherTabs', contextMenu.value.tab.fileId)
  }
  hideContextMenu()
}

function handleCloseLeft() {
  if (contextMenu.value.tab) {
    emit('closeLeftTabs', contextMenu.value.tab.fileId)
  }
  hideContextMenu()
}

function handleCloseRight() {
  if (contextMenu.value.tab) {
    emit('closeRightTabs', contextMenu.value.tab.fileId)
  }
  hideContextMenu()
}

function handleCloseAll() {
  emit('closeAllTabs')
  hideContextMenu()
}

function handleTogglePin() {
  if (contextMenu.value.tab) {
    emit('togglePinTab', contextMenu.value.tab.fileId)
  }
  hideContextMenu()
}

let dragIndex = -1

function handleDragStart(index, event) {
  dragIndex = index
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
  dragIndex = -1
}

function handleClickOutside() {
  hideContextMenu()
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleClickOutside)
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

/* 上下文菜单 - 玻璃态 */
.context-menu {
  position: fixed;
  z-index: 9999;
  min-width: 190px;
  padding: 0.5rem;
  background: var(--menu-bg);
  border: 1px solid var(--menu-border);
  border-radius: 0.625rem;
  box-shadow: var(--overlay-shadow);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  transform-origin: top left;
}

.context-menu-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.55rem 0.75rem;
  border-radius: 0.5rem;
  cursor: pointer;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
  transition: all 0.15s ease;
}

.context-menu-item:hover {
  background: var(--menu-hover);
  transform: translateX(2px);
}

.context-menu-item svg {
  width: 1rem;
  height: 1rem;
  opacity: 0.6;
  transition: opacity 0.15s ease;
}

.context-menu-item:hover svg {
  opacity: 1;
}

.context-menu-item span:last-child:not(.shortcut) {
  flex: 1;
}

.shortcut {
  margin-left: auto;
  font-size: 0.7rem;
  font-weight: 500;
  color: var(--text-muted);
  padding: 0.125rem 0.375rem;
  background: var(--hover-bg);
  border-radius: 0.25rem;
}

.context-menu-divider {
  height: 1px;
  margin: 0.375rem 0;
  background: var(--menu-border);
}

/* 上下文菜单动画 */
.context-enter-active,
.context-leave-active {
  transition: all 0.18s cubic-bezier(0.4, 0, 0.2, 1);
}

.context-enter-from,
.context-leave-to {
  opacity: 0;
  transform: scale(0.95);
}
</style>
