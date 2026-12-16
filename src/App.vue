<template>
  <div
    ref="appRootRef"
    class="flex w-screen h-screen overflow-hidden app-root"
    :class="[themeClass, { 'zen-mode': isZenModeActive }]"
    :style="appRootStyle"
  >
    <button v-if="!hideSidebar && !isZenModeActive" class="sidebar-dismiss" aria-label="收起侧栏" @click="toggleSidebar"></button>
    <div ref="appViewportRef" class="app-viewport-shell" :style="appViewportStyle">
      <!-- 文件管理器 -->
      <div
        v-show="!isZenModeActive && !hideSidebar"
        class="relative file-manager-wrapper"
        :style="{ width: fileManagerWidth + 'px' }"
      >
        <header class="library-head">
          <div class="library-brand">
            <img class="brand-icon" src="../favicon.svg" alt="" width="32" height="32" />
            <strong>MDViewer</strong>
            <button title="全局搜索  Ctrl+K" aria-label="全局搜索" @click="handleOpenCommandPalette"><Search :size="17" /></button>
          </div>
          <div class="open-actions">
            <button class="open-doc" @click="openDisk('file')" title="打开磁盘文件  Ctrl+O"><FileText :size="16" />打开文件</button>
            <button title="打开文件夹  Ctrl+Shift+O" aria-label="打开文件夹" @click="openDisk('folder')"><FolderOpen :size="17" /></button>
            <button title="新建磁盘文档  Ctrl+N" aria-label="新建磁盘文档" @click="newDisk"><FilePlus2 :size="17" /></button>
          </div>
          <div class="library-switch">
            <button :aria-pressed="diskMode" @click="diskMode = true"><HardDrive :size="15" />磁盘</button>
            <button :aria-pressed="!diskMode" @click="diskMode = false"><Library :size="15" />工作区</button>
          </div>
        </header>
        <DiskExplorer v-show="diskMode" ref="explorer" :disk="disk" :current="currentFile" :ask="ask" :notify="showAppAlert" />
        <FileManager
          v-show="!diskMode"
          ref="fileManagerRef"
          :root-files="rootFiles"
          :archived-files="archivedFiles"
          :recent-files="fileSystem.recentFiles.value"
          :files="fileSystem.files.value"
          :current-file-id="currentFileId"
          :get-children="getChildren"
          :is-dark="isDark"
          :sort-mode="fileSystem.sortMode.value"
          :sort-direction="fileSystem.sortDirection.value"
          :get-sorted-files="fileSystem.getSortedFiles"
          :auto-rename-file-id="autoRenameFileId"
          @select-file="handleSelectFile"
          @create-file="handleCreateFile"
          @create-folder="handleCreateFolder"
          @delete-file="handleDeleteFile"
          @rename-file="handleRenameFile"
          @archive-file="handleArchiveFile"
          @unarchive-file="handleUnarchiveFile"
          @empty-trash="handleEmptyTrash"
          @duplicate-file="handleDuplicateFile"
          @export-file="handleExportFile"
          @move-file="handleMoveFile"
          @reorder-file="handleReorderFile"
          @set-sort-mode="handleSetSortMode"
          @toggleFavorite="handleToggleFavorite"
          @open-import="showImportModal = true"
          @auto-rename-consumed="handleAutoRenameConsumed"
        />
      </div>

      <div
        v-if="!isZenModeActive && !hideSidebar"
        class="resize-handle" 
        @mousedown="startFileManagerResize"
        :class="{ 'is-resizing': isFileManagerResizing }"
      >
        <div class="resize-line"></div>
      </div>

      <!-- 编辑器区域 -->
      <div ref="editorAreaRef" class="flex-1 min-w-0 flex flex-col editor-wrapper">
        <EditorTabs v-if="!isZenModeActive && tabs.length"
          :tabs="displayTabs" :active-tab-id="currentFileId" :is-dark="isDark"
          :dirty="disk.dirty.value.map(d => d.id)"
          @close-tab="closeTabs([$event])"
          @set-active-tab="handleTabChange"
          @close-other-tabs="closeRange($event, 'others')"
          @close-left-tabs="closeRange($event, 'left')"
          @close-right-tabs="closeRange($event, 'right')"
          @close-all-tabs="closeTabs(tabs.map(t => t.fileId))"
          @move-tab="moveTab" @toggle-pin-tab="togglePinTab" @rename-tab="handleRenameFile" />
        <Editor
          v-if="currentFile"
          :content="currentFile?.content || ''"
          :current-file="currentFile"
          :is-preview-mode="isPreviewMode"
          :is-fullscreen-preview="isFullscreenPreview"
          :is-zen-mode="isZenModeActive"
          :split-position="splitPosition"
          :is-resizing="isResizing"
          :is-dark="isDark"
          :theme="theme"
          :preview-page-width="appPreviewPageWidth"
          @update:content="handleUpdateContent"
          @update:previewPageWidth="handleUpdatePreviewPageWidth"
          @togglePreviewMode="togglePreviewMode"
          @toggleFullscreenPreview="toggleFullscreenPreview"
          @toggleZenMode="handleToggleZenMode"
          @exitPreviewMode="exitPreviewMode"
          @startResize="startResize"
          @open-themes="showThemePicker = true"
          @save="handleSave" @save-as="handleSaveAs"
          @open-link="openLink" @reload="disk.reload(currentFile)"
          @toggle-sidebar="toggleSidebar"
          @paste-image="pasteScreenshot"
          @exportWorkspace="handleExportWorkspace"
          @open-preview-help="showPreviewHelp = true"
          @notify="showAppAlert"
          ref="editorComponent"
        />

        <Transition name="fade-scale" mode="out-in">
          <div v-if="!currentFile" class="w-full h-full flex items-center justify-center empty-state">
            <button class="empty-theme" title="外观主题" aria-label="外观主题" aria-haspopup="dialog" @click="showThemePicker = true">
              <Palette :size="18" />
            </button>
            <div class="text-center empty-content">
              <div class="empty-icon-wrapper">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-20 h-20 mx-auto mb-6 empty-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <div class="empty-icon-glow"></div>
              </div>
              <h2 class="text-xl font-semibold mb-3 empty-title">没有打开的文档</h2>
              <p class="text-sm opacity-60 empty-desc">打开磁盘文档，或在工作区中继续写作</p>
              <button v-if="hideSidebar" class="empty-sidebar" @click="toggleSidebar">显示侧栏</button>
              <div class="empty-actions"><button @click="openDisk('file')">打开文件</button><button @click="newDisk">新建文档</button></div>
              <div class="mt-6 flex items-center justify-center gap-2 empty-hint">
                <kbd class="px-2 py-1 rounded text-xs font-mono border empty-kbd">Ctrl</kbd>
                <span class="text-xs opacity-40">+</span>
                <kbd class="px-2 py-1 rounded text-xs font-mono border empty-kbd">K</kbd>
                <span class="text-xs opacity-50 ml-1">全局入口</span>
              </div>
            </div>
          </div>
        </Transition>
      </div>
    </div>

    <Transition name="external-file-drop">
      <div
        v-if="isExternalFileDragging"
        class="external-file-drop-overlay"
        role="status"
        aria-live="polite"
        aria-label="松开鼠标打开文件"
      >
        <div class="external-file-drop-card">
          <div class="external-file-drop-icon" aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
              <path stroke-linecap="round" stroke-linejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
          </div>
          <strong>松开即可打开文件</strong>
          <span>支持 Markdown、纯文本、HTML 和工作区 JSON</span>
        </div>
      </div>
    </Transition>

    <ThemePicker v-if="showThemePicker" :current="theme" @select="setTheme" @close="showThemePicker = false" />

    <!-- 导入文件弹窗 -->
    <Transition name="modal">
      <ImportModal
        v-if="showImportModal"
        ref="importModalRef"
        :visible="showImportModal"
        :is-dark="isDark"
        @close="showImportModal = false"
        @import="handleImport"
      />
    </Transition>

    <!-- 命令面板 -->
    <CommandPalette
      v-if="showCommandPalette"
      :visible="showCommandPalette"
      :is-dark="isDark"
      :commands="commandPaletteCommands"
      :files="searchableFiles"
      @close="showCommandPalette = false"
      @execute="handleCommandExecute"
      @open-file="handleCommandPaletteOpenFile"
    />

    <PreviewHelpPanel
      :visible="showPreviewHelp"
      :is-dark="isDark"
      @close="showPreviewHelp = false"
    />

    <ConfirmModal
      :visible="confirmDialog.visible"
      :is-dark="isDark"
      :title="confirmDialog.title"
      :message="confirmDialog.message"
      :icon-type="confirmDialog.iconType"
      :confirm-text="confirmDialog.confirmText"
      :cancel-text="confirmDialog.cancelText"
      :confirm-variant="confirmDialog.confirmVariant"
      @confirm="resolveConfirmDialog(true)"
      @cancel="resolveConfirmDialog(false)"
    />

    <TransitionGroup
      name="app-alert"
      tag="div"
      class="app-alert-stack"
      aria-live="polite"
      aria-atomic="false"
    >
      <div
        v-for="item in appAlerts"
        :key="item.id"
        class="app-alert"
        :class="`app-alert-${item.type}`"
        role="status"
      >
        <div class="app-alert-icon">
          <svg v-if="item.type === 'success'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
          </svg>
          <svg v-else-if="item.type === 'error'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
          <svg v-else-if="item.type === 'warning'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
          </svg>
          <svg v-else xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
        </div>
        <div class="app-alert-copy">
          <strong>{{ item.title }}</strong>
          <span>{{ item.message }}</span>
        </div>
        <button class="app-alert-close" type="button" title="关闭提示" @click="removeAppAlert(item.id)">
          ×
        </button>
      </div>
    </TransitionGroup>

    <DiskDialog ref="dialog" />
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted, watch } from 'vue'
import { FileText, FilePlus2, FolderOpen, Search, HardDrive, Library, Palette } from '@lucide/vue'
import { getCurrentWindow } from '@tauri-apps/api/window'
import DiskExplorer from './components/DiskExplorer.vue'
import DiskDialog from './components/DiskDialog.vue'
import EditorTabs from './components/EditorTabs.vue'
import { useDiskFiles } from './composables/useDiskFiles.js'
import * as fs from './services/disk.js'
import { textFile } from './services/documentCodec.js'
import Editor from './components/Editor.vue'
import FileManager from './components/FileManager.vue'
import ImportModal from './components/ImportModal.vue'
import CommandPalette from './components/CommandPalette.vue'
import PreviewHelpPanel from './components/PreviewHelpPanel.vue'
import ConfirmModal from './components/ConfirmModal.vue'
import { useFileSystem, parseWorkspaceContent } from './composables/useFileSystem.js'
import ThemePicker from './components/ThemePicker.vue'
import { THEME_OPTIONS, useTheme } from './composables/useTheme.js'
import { useTabs } from './composables/useTabs.js'
import { useKeyboardShortcuts } from './composables/useKeyboardShortcuts.js'
import { useEditHistory } from './composables/useEditHistory.js'

const { theme, isDark, toggleTheme, toggleThemePrevious, setTheme } = useTheme()
const fileSystem = useFileSystem()
const { tabs, activeTabId, openTab, closeTab, validateTabs, updateTabName, moveTab, togglePinTab } = useTabs()
const explorer = ref(null)
const dialog = ref(null)
const ask = options => dialog.value.ask(options)
const diskMode = ref(fs.canPick)
const hideSidebar = ref(window.innerWidth < 760)
const toggleSidebar = () => { hideSidebar.value = !hideSidebar.value }

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const appRootRef = ref(null)
const appViewportRef = ref(null)
const editorAreaRef = ref(null)
const importModalRef = ref(null)
const getViewportRect = () => appViewportRef.value?.getBoundingClientRect() || null

const showImportModal = ref(false)
const isExternalFileDragging = ref(false)
const showCommandPalette = ref(false)
const showPreviewHelp = ref(false)
const showThemePicker = ref(false)
const appAlerts = ref([])
const appAlertTimers = new Map()
let appAlertId = 0
const confirmDialog = ref({
  visible: false,
  title: '确认操作',
  message: '确定要执行此操作吗？',
  iconType: 'warning',
  confirmText: '确认',
  cancelText: '取消',
  confirmVariant: 'danger'
})
let confirmDialogResolver = null
let externalFileDragDepth = 0

const editorComponent = ref(null)
const fileManagerRef = ref(null)
const editorRef = computed(() => editorComponent.value?.editorRef)
const splitEditorRef = computed(() => editorComponent.value?.splitEditorRef)

const isPreviewMode = ref(false)
const isFullscreenPreview = ref(false)
const isZenMode = ref(false)
const autoRenameFileId = ref(null)
const isZenModeActive = computed(
  () => isZenMode.value && isPreviewMode.value
)
const splitPosition = ref(50)
const isResizing = ref(false)
const PREVIEW_PAGE_WIDTH_KEY = 'blur_editor_preview_page_width'
const LAST_SEARCH_QUERY_KEY = 'blur_editor_last_search_query'

const fileManagerWidth = ref(parseInt(localStorage.getItem('fileManagerWidth')) || 268)
const isFileManagerResizing = ref(false)
const FILE_MANAGER_RESIZE_CLASS = 'file-manager-resize-active'
const appRootStyle = computed(() => ({
  '--app-root-outside-bg': 'color-mix(in srgb, var(--editor-bg) 90%, var(--text-muted) 10%)'
}))
const DEFAULT_PREVIEW_PAGE_WIDTH = 80
const appPreviewPageWidth = ref(clamp(parseInt(localStorage.getItem(PREVIEW_PAGE_WIDTH_KEY) || DEFAULT_PREVIEW_PAGE_WIDTH, 10), 40, 100))
const appViewportStyle = computed(() => ({ '--reading-width': appPreviewPageWidth.value + '%' }))
const handleUpdatePreviewPageWidth = (value) => {
  appPreviewPageWidth.value = clamp(parseInt(value || DEFAULT_PREVIEW_PAGE_WIDTH, 10), 40, 100)
  localStorage.setItem(PREVIEW_PAGE_WIDTH_KEY, String(appPreviewPageWidth.value))
}

function getAppAlertTitle(type) {
  switch (type) {
    case 'success':
      return '操作成功'
    case 'warning':
      return '请注意'
    case 'error':
      return '操作失败'
    default:
      return '提示'
  }
}

function normalizeAppAlert(input, fallbackType = 'info') {
  const payload = typeof input === 'string'
    ? { message: input, type: fallbackType }
    : { ...(input || {}) }
  const candidateType = payload.type || payload.variant || fallbackType
  const type = ['success', 'warning', 'error', 'info'].includes(candidateType)
    ? candidateType
    : 'info'
  const message = String(payload.message || '').trim()

  return {
    message,
    type,
    title: payload.title || getAppAlertTitle(type),
    duration: Number.isFinite(payload.duration) ? payload.duration : (type === 'error' ? 5200 : 3600)
  }
}

function removeAppAlert(id) {
  const timer = appAlertTimers.get(id)
  if (timer) {
    window.clearTimeout(timer)
    appAlertTimers.delete(id)
  }
  appAlerts.value = appAlerts.value.filter((item) => item.id !== id)
}

function showAppAlert(input, fallbackType = 'info') {
  const alert = normalizeAppAlert(input, fallbackType)
  if (!alert.message) return

  const item = { ...alert, id: ++appAlertId }
  const nextAlerts = [item, ...appAlerts.value].slice(0, 4)
  const nextIds = new Set(nextAlerts.map((nextItem) => nextItem.id))

  appAlertTimers.forEach((timer, id) => {
    if (!nextIds.has(id)) {
      window.clearTimeout(timer)
      appAlertTimers.delete(id)
    }
  })

  appAlerts.value = nextAlerts

  if (item.duration > 0) {
    const timer = window.setTimeout(() => removeAppAlert(item.id), item.duration)
    appAlertTimers.set(item.id, timer)
  }
}

function resetConfirmDialog() {
  confirmDialog.value = {
    visible: false,
    title: '确认操作',
    message: '确定要执行此操作吗？',
    iconType: 'warning',
    confirmText: '确认',
    cancelText: '取消',
    confirmVariant: 'danger'
  }
}

function resolveConfirmDialog(result) {
  const resolver = confirmDialogResolver
  confirmDialogResolver = null
  resetConfirmDialog()
  resolver?.(result)
}

function showConfirmDialog(options = {}) {
  if (confirmDialogResolver) {
    resolveConfirmDialog(false)
  }

  confirmDialog.value = {
    visible: true,
    title: options.title || '确认操作',
    message: options.message || '确定要执行此操作吗？',
    iconType: options.iconType || 'warning',
    confirmText: options.confirmText || '确认',
    cancelText: options.cancelText || '取消',
    confirmVariant: options.confirmVariant || 'danger'
  }

  return new Promise((resolve) => {
    confirmDialogResolver = resolve
  })
}

function startFileManagerResize(e) {
  e.preventDefault()
  isFileManagerResizing.value = true
  document.body.classList.add(FILE_MANAGER_RESIZE_CLASS)
  document.addEventListener('mousemove', onFileManagerResize)
  document.addEventListener('mouseup', stopFileManagerResize)
  document.addEventListener('selectstart', preventFileManagerResizeSelection)
}

function onFileManagerResize(e) {
  if (!isFileManagerResizing.value) return
  e.preventDefault()
  const rect = getViewportRect()
  const appLeft = rect?.left ?? 0
  const appWidth = rect?.width || window.innerWidth
  const newWidth = e.clientX - appLeft
  const maxFileManagerWidth = appWidth - 220
  if (newWidth > 226 && newWidth < maxFileManagerWidth) {
    fileManagerWidth.value = newWidth
    localStorage.setItem('fileManagerWidth', newWidth.toString())
  }
}

function preventFileManagerResizeSelection(e) {
  if (isFileManagerResizing.value) {
    e.preventDefault()
  }
}

function stopFileManagerResize() {
  isFileManagerResizing.value = false
  document.body.classList.remove(FILE_MANAGER_RESIZE_CLASS)
  document.removeEventListener('mousemove', onFileManagerResize)
  document.removeEventListener('mouseup', stopFileManagerResize)
  document.removeEventListener('selectstart', preventFileManagerResizeSelection)
}

const diskId = ref(null)
const disk = useDiskFiles({
  notify: showAppAlert, ask, activate: openFileAt,
  resetHistory: id => { if (currentFileId.value === id) resetEditHistoryForCurrentFile() },
  beforeClose: () => disk.checkClose(disk.documents.map(d => d.id))
})
const currentFile = computed(() => disk.documents.find(d => d.id === diskId.value) || fileSystem.currentFile.value)
const currentFileId = computed(() => currentFile.value?.id || null)
const searchableFiles = computed(() => [...disk.documents, ...fileSystem.files.value])
const displayTabs = computed(() => tabs.value.map(t => ({ ...t, path: disk.documents.find(d => d.id === t.fileId)?.entry?.path })))
const toggleMobile = () => { if (window.innerWidth < 760) hideSidebar.value = true }
function selectDocument(fileId) {
  const doc = disk.documents.find(d => d.id === fileId)
  diskId.value = doc?.id || null
  if (!doc) fileSystem.setCurrentFile(fileId)
  diskMode.value = !!doc
  toggleMobile()
}

function changeContent(content) {
  const doc = currentFile.value
  if (doc?.isDisk) disk.edit(doc, content)
  else if (doc) fileSystem.updateFileContent(doc.id, content)
}

async function closeTabs(ids) {
  if (!await disk.checkClose(ids)) return
  const activeClosed = ids.includes(currentFileId.value)
  ids.forEach(id => closeTab(id))
  disk.remove(ids)
  if (activeClosed) {
    if (activeTabId.value) handleTabChange(activeTabId.value)
    else {
      diskId.value = null
      fileSystem.currentFileId.value = null
      isZenMode.value = false
    }
  }
}

function closeRange(fileId, side) {
  const i = tabs.value.findIndex(t => t.fileId === fileId)
  if (i < 0) return
  closeTabs(tabs.value.filter((_, j) => side === 'left' ? j < i : side === 'right' ? j > i : j !== i).map(t => t.fileId))
}

const rootFiles = fileSystem.rootFiles
const archivedFiles = fileSystem.archivedFiles
const lastSearchQuery = ref(localStorage.getItem(LAST_SEARCH_QUERY_KEY) || '')
const lastSearchLineIndex = ref(-1)
const lastSearchFileId = ref(null)
const editHistory = useEditHistory(
  () => currentFile.value?.content ?? '',
  changeContent
)

const themeClass = computed(() => `theme-${theme.value}`)

function getChildren(parentId) {
  return fileSystem.getChildren(parentId)
}

function syncDisplayModeForFile(fileId) {
  const file = searchableFiles.value.find((item) => item.id === fileId)
  const hasContent = Boolean(String(file?.content || '').trim())

  isPreviewMode.value = hasContent
  isFullscreenPreview.value = hasContent
  if (!hasContent) {
    isZenMode.value = false
  }
}

function handleSelectFile(fileId) {
  selectDocument(fileId)
  syncDisplayModeForFile(fileId)
}

function handleCreateFile(parentId) {
  const newFile = fileSystem.createFile(parentId)
  if (newFile) {
    selectDocument(newFile.id)
    syncDisplayModeForFile(newFile.id)
  }
}

function handleCreateFolder(parentId) {
  const newFolder = fileSystem.createFolder(parentId)
  if (newFolder) {
    autoRenameFileId.value = newFolder.id
  }
}

function handleAutoRenameConsumed(fileId) {
  if (autoRenameFileId.value === fileId) {
    autoRenameFileId.value = null
  }
}

function getDescendantFileIds(fileId) {
  const ids = [fileId]
  const file = fileSystem.files.value.find(f => f.id === fileId)
  if (file && file.type === 'folder') {
    const children = fileSystem.files.value.filter(f => f.parentId === fileId)
    children.forEach(child => {
      ids.push(...getDescendantFileIds(child.id))
    })
  }
  return ids
}

function handleDeleteFile(fileId) {
  const file = fileSystem.files.value.find((f) => f.id === fileId)
  if (!file) return

  const idsToClose = getDescendantFileIds(fileId)
  const deleted = fileSystem.deleteFile(fileId)
  if (deleted) {
    idsToClose.forEach(id => closeTab(id))
    syncDisplayModeForFile(currentFileId.value)
  }
}

function handleRenameFile({ fileId, newName }) {
  const renamed = fileSystem.renameFile(fileId, newName)
  if (renamed) updateTabName(fileId, newName)
  if (!renamed) {
    showAppAlert('同一文件夹下已存在同名项目，请换一个名称。', 'warning')
  }
}

function handleArchiveFile(fileId) {
  const idsToClose = getDescendantFileIds(fileId)
  const archived = fileSystem.archiveFile(fileId)
  if (archived) {
    idsToClose.forEach((id) => closeTab(id))
    syncDisplayModeForFile(currentFileId.value)
  }
}

async function handleUnarchiveFile(fileId) {
  const file = fileSystem.files.value.find((f) => f.id === fileId)
  const name = file?.name || '该项目'
  const confirmed = await showConfirmDialog({
    title: '恢复项目',
    message: `恢复「${name}」？`,
    iconType: 'info',
    confirmText: '恢复',
    confirmVariant: 'primary'
  })
  if (!confirmed) return

  fileSystem.unarchiveFile(fileId)
}

async function handleEmptyTrash() {
  const archivedCount = fileSystem.archivedFiles.value.length
  if (archivedCount === 0) return
  const confirmed = await showConfirmDialog({
    title: '清空回收站',
    message: `确定清空回收站中的 ${archivedCount} 个项目吗？此操作无法撤销。`,
    iconType: 'warning',
    confirmText: '清空',
    confirmVariant: 'danger'
  })
  if (!confirmed) return

  const idsToClose = new Set()
  fileSystem.archivedFiles.value.forEach((file) => {
    getDescendantFileIds(file.id).forEach((id) => idsToClose.add(id))
  })
  fileSystem.emptyTrash()
  idsToClose.forEach((id) => closeTab(id))
  syncDisplayModeForFile(currentFileId.value)
}

function handleDuplicateFile(fileId) {
  const doc = disk.documents.find(d => d.id === fileId)
  if (doc) return disk.newFile(doc, true)
  const newFile = fileSystem.duplicateFile(fileId)
  if (newFile) {
    selectDocument(newFile.id)
    syncDisplayModeForFile(newFile.id)
  }
}

function handleExportFile(fileId) {
  fileSystem.exportFile(fileId)
}

function handleExportWorkspace() {
  fileSystem.exportWorkspace({ includeArchived: true })
}

function handleMoveFile({ fileId, newParentId }) {
  const moved = fileSystem.moveFile(fileId, newParentId)
  if (!moved) {
    showAppAlert('目标文件夹下已存在同名项目，或不能移动到该位置。', 'warning')
  }
}

function handleReorderFile(payload) {
  const reordered = fileSystem.reorderFile(payload.fileId, payload.targetParentId, payload.targetIndex)
  if (reordered) {
    return
  }
  showAppAlert('无法移动到该位置：可能存在同名项目，或目标位置不可用。', 'warning')
}

function handleToggleFavorite({ fileId }) {
  fileSystem.toggleFavorite(fileId)
}

function handleCreateFolderAtRoot() {
  handleCreateFolder(null)
}

function handleSetSortMode(mode) {
  fileSystem.setSortMode(mode)
}

function handleUpdateContent(content) {
  if (currentFile.value) {
    changeContent(content)
    editHistory.saveState(content)
  }
}

function resetEditHistoryForCurrentFile() {
  editHistory.resetHistory(currentFile.value?.content ?? '')
}

function handleUndo() {
  if (!currentFile.value) return
  editHistory.undo()
}

function handleRedo() {
  if (!currentFile.value) return
  editHistory.redo()
}

function handleTabChange(fileId) {
  if (fileId === currentFileId.value) return
  selectDocument(fileId)
  syncDisplayModeForFile(fileId)
  const parentIds = fileSystem.getParentFolderIds(fileId)
  if (parentIds.length > 0 && fileManagerRef.value) {
    fileManagerRef.value.expandToFile(fileId, parentIds)
  }
}

function rememberSearchQuery(searchQuery, fileId, lineIndex = -1) {
  const query = String(searchQuery || '').trim()
  if (!query) return

  lastSearchQuery.value = query
  lastSearchFileId.value = fileId || null
  lastSearchLineIndex.value = Number.isFinite(lineIndex) ? lineIndex : -1
  localStorage.setItem(LAST_SEARCH_QUERY_KEY, query)
}

function normalizeSearchText(value) {
  return String(value || '').toLowerCase()
}

function getSearchLineMatches(content, searchQuery) {
  const query = normalizeSearchText(searchQuery).trim()
  if (!query) return []

  const lines = String(content || '').split('\n')
  let matches = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => normalizeSearchText(line).includes(query))
    .map(({ index }) => index)

  if (matches.length > 0) return matches

  const queryWithoutExtension = query.replace(/\.(md|markdown|txt)$/i, '')
  if (!queryWithoutExtension || queryWithoutExtension === query) return []

  matches = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => normalizeSearchText(line).includes(queryWithoutExtension))
    .map(({ index }) => index)

  return matches
}

function handleRepeatSearch(direction = 1) {
  if (
    !isPreviewMode.value ||
    showCommandPalette.value ||
    showImportModal.value
  ) {
    return false
  }

  const file = currentFile.value
  const query = lastSearchQuery.value.trim()
  if (!file || !query) return false

  const handledInPreview = editorComponent.value?.repeatPreviewSearch?.(direction, query)
  if (handledInPreview) return true

  const matches = getSearchLineMatches(file.content, query)
  if (matches.length === 0) return false

  const sameFile = lastSearchFileId.value === file.id
  const currentLine = sameFile
    ? lastSearchLineIndex.value
    : (direction > 0 ? -1 : Number.POSITIVE_INFINITY)
  const targetLine = direction > 0
    ? (matches.find((index) => index > currentLine) ?? matches[0])
    : ([...matches].reverse().find((index) => index < currentLine) ?? matches[matches.length - 1])

  lastSearchFileId.value = file.id
  lastSearchLineIndex.value = targetLine
  openFileAt(file.id, targetLine, query, { rememberQuery: false })
  return true
}

function findPreviewSearchLineIndex(fileId, searchQuery) {
  const file = searchableFiles.value.find((item) => item.id === fileId)
  const lines = String(file?.content || '').split('\n')
  const query = String(searchQuery || '').trim().toLowerCase()
  if (!query) return 0

  const directIndex = lines.findIndex((line) => line.toLowerCase().includes(query))
  if (directIndex >= 0) return directIndex

  const queryWithoutExtension = query.replace(/\.(md|markdown|txt)$/i, '')
  if (queryWithoutExtension && queryWithoutExtension !== query) {
    const nameIndex = lines.findIndex((line) => line.toLowerCase().includes(queryWithoutExtension))
    if (nameIndex >= 0) return nameIndex
  }

  return 0
}

function openFileAt(fileId, lineIndex = null, searchQuery = '', options = {}) {
  if (!fileId) return

  selectDocument(fileId)
  syncDisplayModeForFile(fileId)
  const parentIds = fileSystem.getParentFolderIds(fileId)
  if (parentIds.length > 0 && fileManagerRef.value) {
    fileManagerRef.value.expandToFile(fileId, parentIds)
  }

  const hasLineIndex = Number.isFinite(lineIndex)
  const shouldHighlightPreview = isPreviewMode.value && String(searchQuery || '').trim()

  if (!hasLineIndex && !shouldHighlightPreview && options.rememberQuery !== false) {
    rememberSearchQuery(searchQuery, fileId, -1)
  }

  if (hasLineIndex || shouldHighlightPreview) {
    const scrollInPreview = isPreviewMode.value
    const targetLineIndex = hasLineIndex
      ? lineIndex
      : findPreviewSearchLineIndex(fileId, searchQuery)

    if (options.rememberQuery !== false) {
      rememberSearchQuery(searchQuery, fileId, targetLineIndex)
    }

    if (!scrollInPreview) {
      isPreviewMode.value = false
      isFullscreenPreview.value = false
      isZenMode.value = false
    }
    nextTick(() => {
      setTimeout(() => {
        if (scrollInPreview) {
          editorComponent.value?.scrollPreviewToLine?.(targetLineIndex, searchQuery)
        } else {
          editorComponent.value?.scrollToLine?.(targetLineIndex)
        }
      }, 0)
    })
  }
}

function finishWorkspaceImport(result) {
  if (!result?.ok) {
    const message = result?.error === 'backup_failed'
      ? '导入前备份创建失败，已取消导入。请先导出工作区备份后再试。'
      : '工作区文件格式无效，未导入。'
    showAppAlert(message, 'error')
    return
  }

  showImportModal.value = false
  const validFileIds = result.files.filter((file) => file.type === 'file').map((file) => file.id)
  validateTabs(validFileIds)
  handleSelectFile(result.currentFileId)
}

function handleImport(payload) {
  if (payload?.type === 'workspace') {
    finishWorkspaceImport(fileSystem.importWorkspace(payload.workspace, { mode: payload.mode }))
    return
  }

  const files = Array.isArray(payload) ? payload : []
  const workspaceMatch = files
    .map((file) => ({ file, workspace: parseWorkspaceContent(file.content) }))
    .find((item) => item.workspace)

  if (workspaceMatch) {
    finishWorkspaceImport(fileSystem.importWorkspace(workspaceMatch.workspace, { mode: 'replace' }))
    return
  }

  let firstNewFile = null
  files.forEach((file, index) => {
    const newFile = fileSystem.createFile(null, file.name, file.content)
    if (index === 0) {
      firstNewFile = newFile
    }
  })
  showImportModal.value = false
  if (firstNewFile) {
    selectDocument(firstNewFile.id)
    syncDisplayModeForFile(firstNewFile.id)
  }
}

function isExternalFileDrag(event) {
  return Array.from(event?.dataTransfer?.types || []).includes('Files')
}

function resetExternalFileDrag() {
  externalFileDragDepth = 0
  isExternalFileDragging.value = false
}

function handleExternalFileDragEnter(event) {
  if (!isExternalFileDrag(event)) return
  event.preventDefault()
  event.stopPropagation()
  externalFileDragDepth += 1
  isExternalFileDragging.value = true
}

function handleExternalFileDragOver(event) {
  if (!isExternalFileDrag(event)) return
  event.preventDefault()
  event.stopPropagation()
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'copy'
  }
}

function handleExternalFileDragLeave(event) {
  if (!isExternalFileDragging.value) return
  event.preventDefault()
  event.stopPropagation()
  externalFileDragDepth = Math.max(0, externalFileDragDepth - 1)
  if (externalFileDragDepth === 0) {
    isExternalFileDragging.value = false
  }
}

async function handleExternalFileDrop(event) {
  if (!isExternalFileDrag(event)) return
  event.preventDefault()
  event.stopPropagation()

  const items = Array.from(event.dataTransfer?.items || [])
  const files = Array.from(event.dataTransfer?.files || [])
  resetExternalFileDrag()
  if (files.length === 0) return
  if (items.length && items.every(item => item.getAsFileSystemHandle) &&
      files.every(f => textFile.test(f.name) || !f.type && !f.name.includes('.'))) {
    try {
      const handles = await Promise.all(items.map(item => item.getAsFileSystemHandle()))
      if (handles.every(Boolean)) {
        for (const handle of handles) await disk.open(fs.webEntry(handle))
        diskMode.value = true
        return
      }
    } catch (error) { disk.report(error); return }
  }

  showCommandPalette.value = false
  showPreviewHelp.value = false
  showImportModal.value = true
  await nextTick()
  await importModalRef.value?.importFiles(files)
}

async function handleRestoreImportBackup() {
  const backup = fileSystem.importBackupInfo.value
  if (!backup) {
    showAppAlert('没有可恢复的导入前备份。', 'info')
    return
  }

  const date = backup.createdAt ? new Date(backup.createdAt).toLocaleString() : '未知时间'
  const count = backup.summary?.totalCount || 0
  const shouldRestore = await showConfirmDialog({
    title: '恢复导入前备份',
    message: `恢复 ${date} 的导入前备份（${count} 个项目）？当前工作区会被替换。`,
    iconType: 'warning',
    confirmText: '恢复备份',
    confirmVariant: 'danger'
  })
  if (!shouldRestore) return

  finishWorkspaceImport(fileSystem.restoreImportBackup())
}

const commandPaletteCommands = computed(() => [
  { id: 'command:open', title: '打开磁盘文件', hint: 'Ctrl+O', group: '磁盘', tags: ['open'] },
  { id: 'command:folder', title: '打开文件夹', hint: 'Ctrl+Shift+O', group: '磁盘', tags: ['folder'] },
  { id: 'command:newDisk', title: '新建磁盘文档', hint: 'Ctrl+N', group: '磁盘' },
  { id: 'command:save', title: '保存到磁盘', hint: 'Ctrl+S', group: '磁盘' },
  { id: 'command:saveAs', title: '另存为', hint: 'Ctrl+Shift+S', group: '磁盘' },
  { id: 'command:newFile', title: '新建工作区文件', hint: '创建 Markdown 文件', group: '文件', tags: ['new', 'file'] },
  { id: 'command:newFolder', title: '新建文件夹', hint: '创建一个新文件夹', group: '文件', tags: ['new', 'folder'] },
  { id: 'command:import', title: '导入文件', hint: '从本地导入 Markdown 文件', group: '文件', tags: ['import', 'file'] },
  { id: 'command:exportWorkspace', title: '导出工作区备份', hint: '导出完整 MDViewer 工作区 JSON', group: '文件', tags: ['export', 'backup', 'workspace'] },
  ...(fileSystem.importBackupInfo.value ? [{
    id: 'command:restoreImportBackup',
    title: '恢复导入前备份',
    hint: '回滚到最近一次导入前的工作区',
    group: '文件',
    tags: ['restore', 'backup', 'import']
  }] : []),
  { id: 'command:duplicate', title: '复制当前文件', hint: '复制当前文件到当前目录', group: '文件', tags: ['copy', 'file'] },
  { id: 'command:togglePreview', title: '切换编辑/预览', hint: '切换编辑与预览模式（Alt+V）', group: '阅读', tags: ['preview'] },
  { id: 'command:toggleSplit', title: '切换分栏', hint: '切换左右分栏模式（Alt+S）', group: '阅读', tags: ['split'] },
  { id: 'command:toggleZen', title: '切换禅模式', hint: '进入/退出禅模式（Alt+Z）', group: '阅读', tags: ['zen'] },
  { id: 'command:toggleOutline', title: '切换文档大纲', hint: '显示或隐藏文档大纲', group: '阅读', tags: ['outline'] },
  { id: 'command:openCommandPalette', title: '打开全局入口', hint: '搜索命令、文件、正文和标签（Ctrl/Cmd+K 或 Alt+G）', group: '系统', tags: ['command', 'search'] },
  ...THEME_OPTIONS.map((item) => ({
    id: `theme:${item.id}`,
    title: `切换主题 · ${item.title}`,
    hint: `${item.dark ? '深色' : '浅色'} · ${item.description}${theme.value === item.id ? ' · 当前使用' : ''}`,
    group: '主题',
    tags: ['theme', item.id],
    theme: item.id
  }))
])

const handleOpenCommandPalette = () => {
  showCommandPalette.value = true
}

const handleCloseCommandPalette = () => {
  showCommandPalette.value = false
}

function handleCommandExecute(command) {
  const id = command?.id || ''
  if (!id) return

  if (id === 'command:open') openDisk('file')
  else if (id === 'command:folder') openDisk('folder')
  else if (id === 'command:newDisk') newDisk()
  else if (id === 'command:save') handleSave()
  else if (id === 'command:saveAs') handleSaveAs()
  else if (id === 'command:newFile') {
    handleCreateFile(null)
  } else if (id === 'command:newFolder') {
    handleCreateFolderAtRoot()
  } else if (id === 'command:import') {
    showImportModal.value = true
  } else if (id === 'command:exportWorkspace') {
    handleExportWorkspace()
  } else if (id === 'command:restoreImportBackup') {
    handleRestoreImportBackup()
  } else if (id === 'command:duplicate' && currentFile.value) {
    handleDuplicateFile(currentFile.value.id)
  } else if (id === 'command:togglePreview') {
    handleTogglePreviewMode()
  } else if (id === 'command:toggleSplit') {
    handleToggleSplitMode()
  } else if (id === 'command:toggleZen') {
    handleToggleZenMode()
  } else if (id === 'command:toggleOutline') {
    handleToggleOutline()
  } else if (id === 'command:openCommandPalette') {
    showCommandPalette.value = true
  } else if (id.startsWith('theme:')) {
    const nextTheme = id.replace('theme:', '')
    setTheme(nextTheme)
  }

  handleCloseCommandPalette()
}

function handleCommandPaletteOpenFile({ fileId, lineIndex, query }) {
  openFileAt(fileId, lineIndex, query)
  showCommandPalette.value = false
}

const togglePreviewMode = () => {
  isPreviewMode.value = !isPreviewMode.value
  if (!isPreviewMode.value) {
    isFullscreenPreview.value = false
    isZenMode.value = false
    setTimeout(() => {
      const editor = editorRef.value || splitEditorRef.value
      if (editor) editor.focus()
    }, 100)
  }
}

const toggleFullscreenPreview = () => {
  isFullscreenPreview.value = !isFullscreenPreview.value
  if (!isFullscreenPreview.value) {
    isZenMode.value = false
  }
}

function handleTogglePreviewMode() {
  if (!isPreviewMode.value) {
    togglePreviewMode()
    toggleFullscreenPreview()
  } else {
    exitPreviewMode()
  }
}

function handleToggleSplitMode() {
  if (!isPreviewMode.value) {
    isPreviewMode.value = true
    isFullscreenPreview.value = false
    isZenMode.value = false
    return
  }

  if (isZenMode.value) {
    isFullscreenPreview.value = !isFullscreenPreview.value
    return
  }

  toggleFullscreenPreview()
}

const exitPreviewMode = () => {
  isPreviewMode.value = false
  isFullscreenPreview.value = false
  isZenMode.value = false
  setTimeout(() => {
    const editor = editorRef.value || splitEditorRef.value
    if (editor) editor.focus()
  }, 100)
}

const handleToggleZenMode = () => {
  if (!isPreviewMode.value) {
    isPreviewMode.value = true
  }
  if (!isFullscreenPreview.value) {
    isFullscreenPreview.value = true
  }
  isZenMode.value = !isZenMode.value
}

const handleToggleOutline = () => {
  editorComponent.value?.toggleOutline?.()
}

function closePreviewVimLayer(options = {}) {
  const exitToEditor = options.exitToEditor !== false

  if (isZenMode.value) {
    isZenMode.value = false
    return true
  }

  if (isFullscreenPreview.value) {
    isFullscreenPreview.value = false
    return true
  }

  if (!exitToEditor) {
    return true
  }

  exitPreviewMode()
  return true
}

function handlePreviewVimKey(event = {}) {
  if (
    !isPreviewMode.value ||
    confirmDialog.value.visible ||
    showCommandPalette.value ||
    showImportModal.value
  ) {
    return false
  }

  const key = String(event.key || '')
  const isHelpKey = key === '?' || (key === '/' && event.shiftKey)

  if (showPreviewHelp.value) {
    if (key === 'Escape' || key.toLowerCase() === 'q' || isHelpKey) {
      showPreviewHelp.value = false
      return true
    }
    return true
  }

  if (isHelpKey) {
    showPreviewHelp.value = true
    return true
  }

  if (key === 'Escape') {
    return true
  }

  if (key.toLowerCase() === 'q') {
    return closePreviewVimLayer()
  }

  if (key === '/' && !event.shiftKey) {
    handleOpenCommandPalette()
    return true
  }

  return !!editorComponent.value?.handlePreviewVimKey?.(event)
}

function handlePreviewVimKeyUp(event = {}) {
  return !!editorComponent.value?.handlePreviewVimKeyUp?.(event)
}

const startResize = (e) => {
  e.preventDefault()
  isResizing.value = true
  document.addEventListener('mousemove', handleResize, { passive: true })
  document.addEventListener('mouseup', stopResize)
}

const handleResize = (e) => {
  if (!isResizing.value) return
  requestAnimationFrame(() => {
    const rect = editorAreaRef.value?.getBoundingClientRect()
    const containerWidth = rect?.width || (window.innerWidth - fileManagerWidth.value)
    if (!containerWidth || containerWidth <= 0) return
    const newPosition = ((e.clientX - (rect?.left ?? 0)) / containerWidth) * 100
    if (newPosition >= 20 && newPosition <= 80) {
      splitPosition.value = newPosition
    }
  })
}

const stopResize = () => {
  isResizing.value = false
  document.removeEventListener('mousemove', handleResize)
  document.removeEventListener('mouseup', stopResize)
}

function openDisk(mode) {
  if (!fs.canPick) {
    showAppAlert('此浏览器只能导入副本。请使用 Chrome、Edge 或桌面版直接保存。', 'warning')
    showImportModal.value = true
    return
  }
  diskMode.value = true
  if (mode === 'folder') {
    hideSidebar.value = false
    isZenMode.value = false
  }
  disk.choose(mode)
}

function newDisk() { disk.newFile() }
function handleSave() { disk.save(currentFile.value) }
function handleSaveAs() { disk.save(currentFile.value, { as: true }) }

async function openLink(href) {
  const doc = currentFile.value
  try {
    if (!doc?.entry) throw new Error('请先从磁盘打开该文档。')
    const entry = await fs.relative(doc.entry, href)
    if (!textFile.test(entry.name)) throw new Error('只支持打开 Markdown 和纯文本链接。')
    await disk.open(entry)
  } catch (error) { disk.report(error) }
}

async function pasteScreenshot({ image, input }) {
  const doc = currentFile.value
  const { selectionStart, selectionEnd } = input
  const original = doc.content
  try {
    if (!doc.entry) throw new Error('请先将文档保存到磁盘。')
    const url = await fs.pasteImage(doc.entry, image)
    if (doc !== currentFile.value || doc.content !== original) {
      showAppAlert('截图已保存至 ' + url + '，文档已切换或发生变化，请手动插入。')
      return
    }
    input.setRangeText('![截图](' + url + ')', selectionStart, selectionEnd, 'end')
    handleUpdateContent(input.value)
  } catch (error) { disk.report(error) }
}

useKeyboardShortcuts({
  blocked: () => confirmDialog.value.visible,
  onSave: handleSave,
  onSaveAs: handleSaveAs,
  onOpen: () => openDisk('file'),
  onOpenFolder: () => openDisk('folder'),
  onNewFile: newDisk,
  onClose: () => currentFileId.value && closeTabs([currentFileId.value]),
  onNextTab: direction => {
    const i = tabs.value.findIndex(t => t.fileId === currentFileId.value)
    if (i !== -1) handleTabChange(tabs.value[(i + direction + tabs.value.length) % tabs.value.length].fileId)
  },
  onToggleSidebar: toggleSidebar,
  onFind: () => editorComponent.value?.find(),
  onSearchFolder: () => {
    if (!disk.folder.value) return openDisk('folder')
    isZenMode.value = false
    diskMode.value = true
    hideSidebar.value = false
    nextTick(() => explorer.value?.focusSearch())
  },
  onUndo: handleUndo,
  onRedo: handleRedo,
  onTogglePreviewMode: handleTogglePreviewMode,
  onToggleSplitMode: handleToggleSplitMode,
  onToggleZenMode: handleToggleZenMode,
  onToggleOutline: handleToggleOutline,
  onToggleTheme: toggleTheme,
  onTogglePrevTheme: toggleThemePrevious,
  onOpenCommandPalette: handleOpenCommandPalette,
  onRepeatSearch: handleRepeatSearch,
  onPreviewVimKey: handlePreviewVimKey,
  onPreviewVimKeyUp: handlePreviewVimKeyUp,
  onEscape: () => {
    if (confirmDialog.value.visible) {
      resolveConfirmDialog(false)
      return
    }
    if (showCommandPalette.value) {
      showCommandPalette.value = false
      return
    }
    if (showPreviewHelp.value) {
      showPreviewHelp.value = false
      return
    }
    if (isZenMode.value) {
      isZenMode.value = false
    }
  }
})

function onResize() { if (window.innerWidth < 760) hideSidebar.value = true }

onMounted(() => {
  window.addEventListener('resize', onResize)
  const validFileIds = fileSystem.files.value.filter(f => f.type === 'file').map(f => f.id)
  validateTabs(validFileIds)
  syncDisplayModeForFile(currentFileId.value)
  window.addEventListener('dragenter', handleExternalFileDragEnter, true)
  window.addEventListener('dragover', handleExternalFileDragOver, true)
  window.addEventListener('dragleave', handleExternalFileDragLeave, true)
  window.addEventListener('drop', handleExternalFileDrop, true)
  window.addEventListener('blur', resetExternalFileDrag)
})

onUnmounted(() => {
  window.removeEventListener('resize', onResize)
  stopFileManagerResize()
  window.removeEventListener('dragenter', handleExternalFileDragEnter, true)
  window.removeEventListener('dragover', handleExternalFileDragOver, true)
  window.removeEventListener('dragleave', handleExternalFileDragLeave, true)
  window.removeEventListener('drop', handleExternalFileDrop, true)
  window.removeEventListener('blur', resetExternalFileDrag)
  appAlertTimers.forEach((timer) => window.clearTimeout(timer))
  appAlertTimers.clear()
  if (confirmDialogResolver) {
    resolveConfirmDialog(false)
  }
})

watch(() => [currentFile.value, currentFile.value?.name], ([file]) => {
  if (file) openTab(file)
}, { immediate: true })
watch(() => [currentFile.value?.name, currentFile.value?.content !== currentFile.value?.saved && currentFile.value?.isDisk], ([name, changed]) => {
  const title = name ? (changed ? '● ' : '') + name + ' · MDViewer' : 'MDViewer'
  document.title = title
  if (fs.desktop) getCurrentWindow().setTitle(title).catch(disk.report)
}, { immediate: true })

watch(currentFileId, () => {
  resetEditHistoryForCurrentFile()
}, { immediate: true })
</script>

<style scoped>
.external-file-drop-overlay {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: grid;
  place-items: center;
  padding: 1.5rem;
  pointer-events: none;
  background: color-mix(in srgb, var(--editor-bg) 72%, transparent);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.external-file-drop-overlay::before {
  content: '';
  position: absolute;
  inset: 1rem;
  border: 2px dashed var(--accent-indigo);
  border-radius: 1.25rem;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent-indigo) 18%, transparent);
}

.external-file-drop-card {
  position: relative;
  display: flex;
  min-width: min(26rem, calc(100vw - 4rem));
  flex-direction: column;
  align-items: center;
  gap: 0.625rem;
  padding: 2rem;
  border: 1px solid color-mix(in srgb, var(--accent-indigo) 28%, transparent);
  border-radius: 1rem;
  background: var(--menu-bg);
  color: var(--text-primary);
  box-shadow: 0 24px 64px color-mix(in srgb, var(--accent-indigo) 20%, transparent);
}

.external-file-drop-icon {
  display: grid;
  width: 3.5rem;
  height: 3.5rem;
  place-items: center;
  margin-bottom: 0.25rem;
  border-radius: 1rem;
  background: color-mix(in srgb, var(--accent-indigo) 12%, transparent);
  color: var(--accent-indigo);
}

.external-file-drop-icon svg {
  width: 2rem;
  height: 2rem;
}

.external-file-drop-card strong {
  font-size: 1.125rem;
  font-weight: 700;
}

.external-file-drop-card span {
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.external-file-drop-enter-active,
.external-file-drop-leave-active {
  transition: opacity 0.18s ease;
}

.external-file-drop-enter-active .external-file-drop-card,
.external-file-drop-leave-active .external-file-drop-card {
  transition: transform 0.18s ease, opacity 0.18s ease;
}

.external-file-drop-enter-from,
.external-file-drop-leave-to,
.external-file-drop-enter-from .external-file-drop-card,
.external-file-drop-leave-to .external-file-drop-card {
  opacity: 0;
}

.external-file-drop-enter-from .external-file-drop-card,
.external-file-drop-leave-to .external-file-drop-card {
  transform: translateY(8px) scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .external-file-drop-enter-active,
  .external-file-drop-leave-active,
  .external-file-drop-enter-active .external-file-drop-card,
  .external-file-drop-leave-active .external-file-drop-card {
    transition: none;
  }
}

.app-root {
  background: var(--app-root-outside-bg, color-mix(in srgb, var(--editor-bg) 90%, var(--text-muted) 10%));
  transition: background var(--transition-normal) ease;
  position: relative;
}

.app-viewport-shell {
  background: var(--editor-bg);
  width: 100%;
  height: 100%;
  min-width: 0;
  display: flex;
}

.file-manager-wrapper {
  flex-shrink: 0;
}

.resize-handle {
  width: 4px;
  cursor: col-resize;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background var(--transition-fast);
}

.resize-handle:hover {
  background: var(--accent-glow);
}

.resize-handle.is-resizing {
  background: var(--brand-soft);
}

.resize-line {
  width: 1px;
  height: 32px;
  background: var(--border-color);
  transition: background var(--transition-fast);
}

.resize-handle:hover .resize-line {
  background: var(--brand);
}

.resize-handle.is-resizing .resize-line {
  background: var(--brand);
  height: 48px;
}

:global(.file-manager-resize-active),
:global(.file-manager-resize-active *) {
  user-select: none !important;
  cursor: col-resize !important;
}

.editor-wrapper {
  position: relative;
  background: var(--editor-bg);
}

/* 空状态 */
.empty-state {
  position: relative;
  background: var(--editor-bg);
}

.empty-theme {
  position: absolute;
  top: 12px;
  right: 14px;
  padding: 8px;
  border-radius: 8px;
  color: var(--text-muted);
}

.empty-theme:hover {
  background: var(--hover-bg);
  color: var(--brand);
}

.empty-content {
  animation: fadeInScale 0.6s ease-out;
}

.empty-icon-wrapper {
  position: relative;
  display: inline-block;
}

.empty-icon {
  color: var(--text-muted);
  opacity: 0.4;
  animation: float 4s ease-in-out infinite;
}

.empty-icon-glow {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 80px;
  height: 80px;
  background: radial-gradient(circle, var(--accent-glow) 0%, transparent 70%);
  opacity: 0.3;
  animation: pulseGlow 3s ease-in-out infinite;
  pointer-events: none;
}

.empty-title {
  color: var(--text-secondary);
  animation: fadeInUp 0.6s ease-out 0.1s both;
}

.empty-desc {
  color: var(--text-muted);
  animation: fadeInUp 0.6s ease-out 0.2s both;
}

.empty-hint {
  animation: fadeInUp 0.6s ease-out 0.3s both;
}

.empty-kbd {
  background: var(--hover-bg);
  border-color: var(--border-color);
  color: var(--text-muted);
  transition: all var(--transition-fast);
}

.empty-kbd:hover {
  border-color: var(--accent-indigo);
  color: var(--accent-indigo);
  box-shadow: 0 0 8px var(--accent-glow);
}

/* 页面切换动画 */
.fade-scale-enter-active,
.fade-scale-leave-active {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.fade-scale-enter-from,
.fade-scale-leave-to {
  opacity: 0;
  transform: scale(0.97);
}

/* 模态框动画 */
.modal-enter-active,
.modal-leave-active {
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-from :deep(.import-modal),
.modal-enter-from :deep(.global-search-modal),
.modal-leave-to :deep(.import-modal),
.modal-leave-to :deep(.global-search-modal) {
  transform: scale(0.96) translateY(8px);
  opacity: 0;
}

/* 应用内提示 */
.app-alert-stack {
  position: fixed;
  top: 1rem;
  right: 1rem;
  width: min(24rem, calc(100vw - 2rem));
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  z-index: 11000;
  pointer-events: none;
}

.app-alert {
  --alert-accent: var(--brand);
  --alert-tint: var(--brand-soft);
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr) 1.75rem;
  align-items: flex-start;
  gap: 0.75rem;
  min-height: 4rem;
  padding: 0.875rem;
  background: color-mix(in srgb, var(--menu-bg) 92%, transparent);
  border: 1px solid var(--border-color);
  border-left: 3px solid var(--alert-accent);
  border-radius: 0.5rem;
  color: var(--text-primary);
  box-shadow: var(--overlay-shadow);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  pointer-events: auto;
}

.app-alert-success {
  --alert-accent: var(--success);
  --alert-tint: var(--success-bg);
}

.app-alert-warning {
  --alert-accent: var(--warning);
  --alert-tint: var(--warning-bg);
}

.app-alert-error {
  --alert-accent: var(--danger);
  --alert-tint: var(--danger-bg);
}

.app-alert-icon {
  width: 2rem;
  height: 2rem;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--alert-accent);
  background: var(--alert-tint);
  flex-shrink: 0;
}

.app-alert-icon svg {
  width: 1.1rem;
  height: 1.1rem;
}

.app-alert-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  line-height: 1.45;
}

.app-alert-copy strong {
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--text-primary);
}

.app-alert-copy span {
  font-size: 0.8125rem;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.app-alert-close {
  width: 1.75rem;
  height: 1.75rem;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--text-muted);
  font-size: 1.2rem;
  line-height: 1;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.app-alert-close:hover {
  background: var(--hover-bg);
  color: var(--text-primary);
}

.app-alert-enter-active,
.app-alert-leave-active {
  transition: opacity 0.2s ease, transform 0.22s cubic-bezier(0.4, 0, 0.2, 1);
}

.app-alert-enter-from,
.app-alert-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.98);
}

.app-alert-move {
  transition: transform 0.2s ease;
}

</style>
