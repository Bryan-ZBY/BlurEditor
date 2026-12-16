<template>
  <div class="editor-tabs" :class="{ 'is-dark': isDark }">
    <div ref="scroll" class="tabs-scroll" role="tablist">
      <div
        v-for="(tab, index) in tabs"
        :key="tab.fileId"
        role="tab"
        :aria-selected="activeTabId === tab.fileId"
        :title="tab.path || tab.fileName"
        tabindex="0"
        @keydown.enter.self="setActiveTab(tab.fileId)"
        class="tab-item"
        :class="{
          active: activeTabId === tab.fileId,
          dirty: isTabDirty(tab.fileId),
          pinned: tab.isPinned,
          renaming: renamingTabId === tab.fileId
        }"
        @click="renamingTabId !== tab.fileId && setActiveTab(tab.fileId)"
        @dblclick="!tab.isDisk && startRename(tab)"
        @contextmenu.prevent="showContextMenu(tab, index, $event)"
        :draggable="renamingTabId !== tab.fileId"
        @dragstart="handleDragStart(index, $event)"
        @dragover.prevent="handleDragOver(index, $event)"
        @drop="handleDrop(index, $event)"
        @dragend="handleDragEnd"
      >
        <HardDrive v-if="tab.isDisk" class="tab-icon" />
        <FileText v-else class="tab-icon" />
        <template v-if="renamingTabId === tab.fileId">
          <input
            ref="renameInput"
            v-model="renameValue"
            class="tab-title-input"
            :class="{ 'duplicate': isRenameDuplicate }"
            @keydown.enter="confirmRename"
            @keydown.escape="cancelRename"
            @blur="confirmRename"
          />
        </template>
        <span v-else class="tab-title">{{ tab.fileName }}</span>
        <span v-if="isTabDirty(tab.fileId)" class="tab-dirty" title="未保存"></span>
        <button
          class="tab-close"
          @click.stop="closeTab(tab.fileId)"
          title="关闭"
        >
          <X />
        </button>
      </div>
    </div>
    <Teleport to="body">
      <Transition name="context">
        <div v-if="contextMenu.visible" class="context-menu" :class="{ 'is-dark': isDark }" :style="contextMenuStyle">
          <div v-if="!contextMenu.tab.isDisk" class="context-menu-item" @click="handleRename">
            <TextCursorInput />
            <span>重命名</span>
          </div>
          <div class="context-menu-divider"></div>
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
            <span>全部关闭</span>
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
import {
  CopyX, FileText, HardDrive, PanelLeftClose, PanelRightClose, PanelsTopLeft,
  Pin, PinOff, TextCursorInput, X
} from '@lucide/vue'
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'

const props = defineProps({
  tabs: { type: Array, default: () => [] },
  activeTabId: { type: String, default: null },
  isDark: { type: Boolean, default: false },
  dirty: { type: Array, default: () => [] }
})

const emit = defineEmits([
  'closeTab',
  'setActiveTab',
  'closeOtherTabs',
  'closeLeftTabs',
  'closeRightTabs',
  'closeAllTabs',
  'moveTab',
  'togglePinTab',
  'renameTab'
])

const contextMenu = ref({
  visible: false,
  x: 0,
  y: 0,
  tab: null,
  index: -1
})

const renamingTabId = ref(null)
const renameValue = ref('')
const renameInput = ref(null)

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
watch(() => props.activeTabId, () => nextTick(() => {
  scroll.value?.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}))
function isTabDirty(fileId) {
  return props.dirty.includes(fileId)
}

function startRename(tab) {
  renamingTabId.value = tab.fileId
  renameValue.value = tab.fileName
  setTimeout(() => {
    if (renameInput.value) {
      renameInput.value.focus()
      const name = tab.fileName
      const lastDot = name.lastIndexOf('.')
      if (lastDot > 0) {
        renameInput.value.setSelectionRange(0, lastDot)
      } else {
        renameInput.value.setSelectionRange(0, name.length)
      }
    }
  }, 0)
}

function cancelRename() {
  renamingTabId.value = null
}

function confirmRename() {
  const newName = renameValue.value.trim()
  if (!newName) {
    cancelRename()
    return
  }
  const tab = props.tabs.find(t => t.fileId === renamingTabId.value)
  if (!tab || newName === tab.fileName) {
    cancelRename()
    return
  }
  if (isRenameDuplicate.value) {
    return
  }
  emit('renameTab', { fileId: tab.fileId, newName })
  renamingTabId.value = null
}

const isRenameDuplicate = computed(() => {
  if (!renamingTabId.value) return false
  const newName = renameValue.value.trim()
  if (!newName) return false
  const tab = props.tabs.find(t => t.fileId === renamingTabId.value)
  if (!tab || newName === tab.fileName) return false
  return props.tabs.some(t => t.fileId !== renamingTabId.value && t.fileName === newName)
})

function handleRename() {
  if (contextMenu.value.tab) {
    startRename(contextMenu.value.tab)
  }
  hideContextMenu()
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
  align-items: stretch;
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
  border-right: 1px solid var(--tabs-border);
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;
  background: var(--tab-bg);
  color: var(--tab-text);
  user-select: none;
  font-size: 0.8125rem;
}

.tab-item::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--brand);
  border-radius: 2px 2px 0 0;
  transform: scaleX(0);
  transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}

.tab-item:hover {
  background: var(--tab-hover-bg);
  color: var(--tab-active-text);
}

.tab-item:hover::after {
  transform: scaleX(0.3);
}

.tab-item.active {
  background: var(--tab-active-bg);
  color: var(--tab-active-text);
}

.tab-item.active::after {
  transform: scaleX(1);
}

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

/* 未保存指示器 - 脉冲动画 */
.tab-dirty {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--brand);
}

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

.tab-item:hover .tab-close,
.tab-item.dirty .tab-close {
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
