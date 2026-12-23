<template>
  <div
    ref="appRootRef"
    class="flex w-screen h-screen overflow-hidden app-root"
    :class="[themeClass, { 'zen-mode': isZenModeActive }]"
    :style="appRootStyle"
  >
    <button v-if="!hideSidebar && !isZenModeActive" class="sidebar-dismiss" aria-label="收起侧栏" @click="toggleSidebar"></button>
    <div class="app-viewport-shell" :class="{'stack-source':stackSource || stackCompare}">
      <!-- 文件管理器 -->
      <div
        v-show="!isZenModeActive && !hideSidebar"
        class="relative file-manager-wrapper"
        :style="{ width: sidebarWidth + 'px' }" :class="{ shared: sharedSidebar }"
      >
        <header class="library-head">
          <div class="library-brand">
            <img class="brand-icon" src="../favicon.svg" alt="" width="32" height="32" />
            <strong>MDViewer</strong>
            <button v-tip aria-keyshortcuts="Control+K" aria-label="全局搜索" @click="handleOpenCommandPalette"><Search :size="17" /></button>
          </div>
          <div class="open-actions">
            <button class="open-doc" @click="openDisk('file')" v-tip aria-description="打开磁盘文件" aria-keyshortcuts="Control+O"><FileText :size="16" />打开文件</button>
            <button v-tip aria-keyshortcuts="Control+Shift+O" aria-label="打开文件夹" @click="openDisk('folder')"><FolderOpen :size="17" /></button>
            <button v-tip aria-keyshortcuts="Control+N" aria-label="新建磁盘文档" @click="newDisk"><FilePlus2 :size="17" /></button>
          </div>
          <div v-if="sharedSidebar" class="sidebar-switch" role="group" aria-label="侧栏内容">
            <button :aria-pressed="!inOutline" @click="setSide(false)">文件</button>
            <button :aria-pressed="inOutline" @click="setSide(true)">大纲</button>
          </div>
        </header>
        <div v-show="inOutline" id="sidebar-outline"></div>
        <div v-show="!inOutline || singleFile" class="sidebar-files" :class="{ 'recent-only': inOutline }">
          <DiskExplorer :catalog="catalog" :theme="theme" ref="explorer" :disk="disk" :current="currentFile" :history-items="historyItems"
            :recent-only="inOutline && singleFile" :ask="ask" :notify="showAppAlert" @commands="handleOpenCommandPalette" @visit="visit" />
        </div>
      </div>

      <div
        v-if="!isZenModeActive && !hideSidebar"
        class="resize-handle" 
        @pointerdown="startResize($event, true)"
        :class="{ 'is-resizing': isFileManagerResizing }"
      >
        <div class="resize-line"></div>
      </div>

      <!-- 编辑器区域 -->
      <div class="flex-1 min-w-0 flex flex-col editor-wrapper">
        <EditorTabs v-if="!isZenModeActive && tabs.length"
          :tabs="displayTabs" :documents="disk.documents" @compare="compareTab" @drag-tab="dragTab=$event" @notify="showAppAlert" :active-tab-id="currentFileId" :is-dark="isDark"
          :dirty="disk.dirty.value.map(d => d.id)"
          @close-tab="closeTabs([$event])"
          @new-document="newDisk"
          @set-active-tab="handleTabChange"
          @close-other-tabs="closeRange($event, 'others')"
          @close-left-tabs="closeRange($event, 'left')"
          @close-right-tabs="closeRange($event, 'right')"
          @close-all-tabs="closeTabs(tabs.filter(t => !t.isPinned).map(t => t.fileId))"
          @move-tab="moveTab" @toggle-pin-tab="togglePinTab">
          <button v-if="fs.desktop" class="window-pin" v-tip aria-label="窗口置顶" aria-keyshortcuts="Control+Alt+T"
            :aria-pressed="windowPinned" @click="toggleWindowPin"><Pin :size="16"/></button>
          <button class="theme-switch" aria-label="外观主题" aria-haspopup="dialog"
            v-tip :aria-description="'外观主题 · '+themeName" aria-keyshortcuts="Alt+L Alt+N"
            @click="showThemePicker=true"><Palette :size="16"/><span>{{themeName}}</span></button>
        </EditorTabs>
        <div v-if="dragTab && dragTab!==currentFileId" class="compare-drop" @dragover.prevent @drop.prevent="dropTab">
          <Columns2/>松开在右侧对读
        </div>
        <button v-if="returnVisible && previousVisit && !isZenModeActive" class="return-float" v-tip aria-keyshortcuts="Alt+ArrowLeft"
          :aria-description="previousVisit" @click="travel(true)"><ArrowLeft :size="15"/>返回刚才位置</button>
        <Editor :key="currentFileId"
          v-if="currentFile"
          :shared-sidebar="sharedSidebar" :outline-layout="outlineLayout"
          :single-file="singleFile"
          :sidebar-width="hideSidebar ? 0 : sidebarWidth"
          :source-width="sourceWidth || compareWidth" @undo="handleUndo" @redo="handleRedo"
          @outline-layout="setOutlineLayout"
          :shelf="shelf" @origin="returnToNote"
          :content="currentFile?.content || ''"
          :current-file="currentFile" :ask="ask" :catalog="catalog" @visit="visit" @new-document="newDisk" @open-document="openDisk('file')" @checkpoint="rememberVisit"
          :is-preview-mode="isPreviewMode"
          :is-fullscreen-preview="isFullscreenPreview"
          :is-zen-mode="isZenModeActive"
          :reading-focus="readingFocus"
          :split-position="splitPosition"
          :is-resizing="isResizing"
          :is-dark="isDark"
          :theme="theme"
          :layout="layout"
          @update:content="handleUpdateContent"
          @togglePreviewMode="togglePreviewMode"
          @toggleFullscreenPreview="toggleFullscreenPreview"
          @toggleZenMode="handleToggleZenMode"
          @toggle-reading-focus="toggleReadingFocus"
          @exitPreviewMode="exitPreviewMode"
          @startResize="startResize"
          @save="handleSave" @save-as="handleSaveAs"
          @open-link="openLink" @reload="disk.reload(currentFile)"
          @compare-disk="disk.compareDisk(currentFile)"
          @toggle-sidebar="toggleSidebar"
          @paste-image="pasteScreenshot"
          @open-preview-help="showPreviewHelp = true"
          @notify="showAppAlert"
          ref="editorComponent">
          <template #continue-reading>
            <ContinueReading :items="historyItems" :limit="3" @open="disk.open($event)"/>
          </template>
          <template #navigation>
            <div class="visit-actions" v-if="previousVisit || nextVisit">
              <button class="icon-btn" v-tip aria-label="返回阅读位置" :aria-description="previousVisit"
                aria-keyshortcuts="Alt+ArrowLeft" :disabled="!previousVisit" @click="travel(true)"><ArrowLeft :size="16"/></button>
              <button class="icon-btn" v-tip aria-label="前进到阅读位置" :aria-description="nextVisit"
                aria-keyshortcuts="Alt+ArrowRight" :disabled="!nextVisit" @click="travel(false)"><ArrowRight :size="16"/></button>
            </div>
          </template>
        </Editor>

        <div v-if="!currentFile" class="w-full h-full flex empty-state custom-scrollbar">
          <button v-if="hideSidebar" class="empty-sidebar" aria-label="显示侧栏" data-tip="显示侧栏" @click="toggleSidebar">
            <PanelLeft :size="18"/>
          </button>
          <button class="empty-theme" data-tip="外观主题" aria-label="外观主题" aria-haspopup="dialog" @click="showThemePicker = true">
            <Palette :size="18" />
          </button>
          <div class="empty-content">
            <h2 class="empty-title"><img src="../favicon.svg" alt="" width="34" height="34"/>MDViewer</h2>
            <p class="text-sm empty-desc">拖入 Markdown 文件，或打开一个本地文件夹。</p>
            <div class="empty-actions">
              <button @click="openDisk('file')"><FileText :size="16"/>打开文件</button>
              <button @click="openDisk('folder')"><FolderOpen :size="16"/>打开文件夹</button>
              <button @click="newDisk"><FilePlus2 :size="16"/>新建文档</button>
            </div>
            <ContinueReading :items="historyItems" @open="disk.open($event)"/>
            <button class="empty-hint" @click="handleOpenCommandPalette"><Search :size="15"/>搜索文件和命令 <kbd class="empty-kbd">Ctrl K</kbd></button>
          </div>
        </div>
      </div>
      <div v-if="compareDoc && !stackCompare" class="resize-handle source-resize" @pointerdown="startResize($event,'compare')"><div class="resize-line"/></div>
      <aside v-if="compareDoc" class="compare-pane" aria-label="跨文档对读" :style="{width:(stackCompare?availableWidth:compareWidth)+'px'}">
        <header><Columns2 :size="16"/><strong :data-tip="compareDoc.entry?.path">{{compareDoc.name}}</strong>
          <small>只读</small>
          <button aria-label="交换对读文档" @click="swapDocuments"><ArrowLeftRight :size="16"/></button>
          <button aria-label="关闭文档对读" @click="compareId=null"><X :size="17"/></button>
        </header>
        <ReadBlock ref="comparePanel" :key="compareDoc.id" :blocks="documentModel(compareDoc).blocks" :entry="compareDoc.entry"
          :theme="theme" :style="{fontSize:layout.size+'px',lineHeight:layout.line}" @rendered="restoreComparison"/>
      </aside>
      <div v-if="sourceOpen && !stackSource" class="resize-handle source-resize"
        @pointerdown="startResize($event, 'source')"><div class="resize-line"></div></div>
      <SourcePane v-if="currentFile" ref="sourcePane" :doc="currentFile" :class="{light:!isDark}"
        :style="{width:(stackSource ? availableWidth : sourceWidth)+'px'}" @notify="showAppAlert" />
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
          <span>打开 Markdown、文本或文件夹，拖入图片可插入当前文档</span>
        </div>
      </div>
    </Transition>

    <ThemePicker v-if="showThemePicker" :layout="layout" :current="theme" @select="setTheme" @close="showThemePicker = false" />

    <!-- 命令面板 -->
    <CommandPalette
      v-if="showCommandPalette"
      :visible="showCommandPalette"
      :is-dark="isDark"
      :commands="commandPaletteCommands"
      :files="searchableFiles" :catalog="catalog" :theme="theme"
      @close="showCommandPalette = false"
      @execute="handleCommandExecute"
      @open-file="handleCommandPaletteOpenFile"
    />

    <PreviewHelpPanel
      :visible="showPreviewHelp"
      :is-dark="isDark"
      @close="showPreviewHelp = false"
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
        <button class="app-alert-close" type="button" data-tip="关闭提示" @click="removeAppAlert(item.id)">
          ×
        </button>
      </div>
    </TransitionGroup>

    <DiskDialog ref="dialog" />
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted, watch, shallowReactive } from 'vue'
import { useExcerptShelf } from './composables/useExcerptShelf.js'
import ReadBlock from './components/ReadBlock.vue'
import { Columns2, ArrowLeftRight, X, FileText, FilePlus2, FolderOpen, Search, Palette, PanelLeft, Pin, ArrowLeft, ArrowRight } from '@lucide/vue'
import { getCurrentWindow } from '@tauri-apps/api/window'
import DiskExplorer from './components/DiskExplorer.vue'
import ContinueReading from './components/ContinueReading.vue'
import { useReadingHistory } from './composables/useReadingHistory.js'
import DiskDialog from './components/DiskDialog.vue'
import EditorTabs from './components/EditorTabs.vue'
import { useCatalog } from './composables/useCatalog.js'
import { useDiskFiles } from './composables/useDiskFiles.js'
import * as fs from './services/disk.js'
import { textFile, imageFile, decodeDocument } from './services/documentCodec.js'
import Editor from './components/Editor.vue'
import { useReadingLayout } from './composables/useReadingLayout.js'
import SourcePane from './components/SourcePane.vue'
import { localFileTarget, sourceTarget } from './services/sourceLinks.js'
import CommandPalette from './components/CommandPalette.vue'
import PreviewHelpPanel from './components/PreviewHelpPanel.vue'
import { migrateNotes } from './services/migration.js'
import ThemePicker from './components/ThemePicker.vue'
import { THEME_OPTIONS, useTheme, resolveTheme } from './composables/useTheme.js'
import { useTabs } from './composables/useTabs.js'
import { useKeyboardShortcuts } from './composables/useKeyboardShortcuts.js'
import { useEditHistory } from './composables/useEditHistory.js'
import { documentModel } from './services/structure.js'
import { reviewExcerpts } from './services/excerpts.js'

const { theme, isDark, toggleTheme, toggleThemePrevious, setTheme } = useTheme()
const themeName = computed(() => resolveTheme(theme.value).title)
const windowPinned = ref(sessionStorage.getItem('window-pin') === 'true')
async function toggleWindowPin() {
  if (!fs.desktop) return
  const next = !windowPinned.value
  try {
    await getCurrentWindow().setAlwaysOnTop(next)
    windowPinned.value = next
    sessionStorage.setItem('window-pin', String(next))
  } catch (error) {
    showAppAlert(String(error), 'error')
  }
}
const { tabs, activeTabId, openTab, closeTab, moveTab, togglePinTab } = useTabs()
const explorer = ref(null)
const dialog = ref(null)
const ask = options => dialog.value.ask(options)

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const appRootRef = ref(null)

const isExternalFileDragging = ref(false)
const showCommandPalette = ref(false)
const showPreviewHelp = ref(false)
const showThemePicker = ref(false)
const appAlerts = ref([])
const appAlertTimers = new Map()
let appAlertId = 0
let externalFileDragDepth = 0

const editorComponent = ref(null)
async function returnToNote(note) {
  let doc=disk.documents.find(doc => doc.id===note.id)
  if (!doc && note.entry) doc=await disk.open(note.entry,{background:true})
  if (!doc) {
    if (!note.entry) showAppAlert({message:'来源文档已关闭',type:'warning'})
    return
  }
  const match=note.anchor && reviewExcerpts([note],documentModel(doc))[0].current
  rememberVisit()
  openFileAt(doc.id,match?.line ?? note.line)
  if (note.anchor && !match) showAppAlert({message:'未能唯一定位摘录，已跳到原记录行附近',type:'warning'})
}
const editorRef = computed(() => editorComponent.value?.editorRef)
const splitEditorRef = computed(() => editorComponent.value?.splitEditorRef)

const isPreviewMode = ref(false)
const isFullscreenPreview = ref(false)
const isZenMode = ref(false)
const readingFocus = ref(false)
const isZenModeActive = computed(() => isZenMode.value && isPreviewMode.value)
const splitPosition = ref(50)
const isResizing = ref(false)
const layout = useReadingLayout()
const LAST_SEARCH_QUERY_KEY = 'blur_editor_last_search_query'

const fileManagerWidth = ref(parseInt(localStorage.getItem('fileManagerWidth')) || 268)
const windowWidth = ref(window.innerWidth)
const sourcePane = ref(null)
const sourceOpen = computed(() => !!sourcePane.value?.visible)
const sourceRatio = ref(.52)
const comparePanel=ref(null)
const compareRatio=ref(.46),compareId=ref(null),dragTab=ref(null)
const compareDoc=computed(()=>!isZenModeActive.value && !sourceOpen.value && currentFile.value &&
  disk.documents.find(d=>d.id===compareId.value && d.id!==currentFileId.value))
const stackCompare=computed(()=>!!compareDoc.value && availableWidth.value<740)
const compareWidth=computed(()=>!compareDoc.value || stackCompare.value?0:
  Math.round(clamp(availableWidth.value*compareRatio.value,320,availableWidth.value-365)))
function compareTab(id){
  if(!id || id===currentFileId.value)return
  if(sourceOpen.value)return showAppAlert('请先关闭源码对照窗。','info')
  compareId.value=id
}
function dropTab(){
  compareTab(dragTab.value)
  dragTab.value=null
}
function restoreComparison(el){
  const pos=compareDoc.value?.position
  if(!pos)return
  nextTick(()=>{el.scrollTop=(pos.ratio || 0)*Math.max(0,el.scrollHeight-el.clientHeight)})
}
function swapDocuments(){
  const from=currentFileId.value,to=compareDoc.value.id
  const panel=comparePanel.value?.$el
  const other=compareDoc.value
  editorComponent.value?.savePosition()
  if(panel){
    other.position={...other.position,id:null,offset:0,ratio:panel.scrollTop/Math.max(1,panel.scrollHeight-panel.clientHeight)}
  }
  handleTabChange(to)
  compareId.value=from
}
const outlineLayout = ref(localStorage.getItem('mdv-outline-layout') || 'auto')
function setOutlineLayout(mode) {
  outlineLayout.value = mode
  localStorage.setItem('mdv-outline-layout', mode)
}
const singleFile = computed(() => !disk.folder.value && !!currentFile.value?.entry)
const sharedSidebar = computed(() => !!currentFile.value &&
  windowWidth.value >= 760 && (outlineLayout.value === 'shared' ||
    (outlineLayout.value !== 'separate' && (singleFile.value || sourceOpen.value || windowWidth.value - fileManagerWidth.value < 840))))
const customSidebarWidth = ref(!!localStorage.getItem('fileManagerWidth'))
const sharedOutlineWidth=ref(Number(localStorage.getItem('mdv-shared-outline-width'))||0)
const sidebarWidth = computed(() => inOutline.value && sharedOutlineWidth.value ? sharedOutlineWidth.value :
  sharedSidebar.value && !customSidebarWidth.value ? 226 : fileManagerWidth.value)
// A narrow split or phone drawer should never overwrite the desktop preference.
const desktopHidden = ref(localStorage.getItem('mdv-sidebar-hidden') === '1')
const drawerHidden = ref(true)
const splitView = computed(() => isPreviewMode.value && !isFullscreenPreview.value)
const splitOverride = ref(null)
watch(splitView, () => { splitOverride.value = null })
const hideSidebar = computed({
  get() {
    if (windowWidth.value < 760) return drawerHidden.value
    if (splitView.value) return splitOverride.value ?? (desktopHidden.value || windowWidth.value - sidebarWidth.value < 1120)
    return desktopHidden.value
  },
  set(hidden) {
    if (windowWidth.value < 760) drawerHidden.value = hidden
    else if (splitView.value) splitOverride.value = hidden
    else {
      desktopHidden.value = hidden
      localStorage.setItem('mdv-sidebar-hidden', hidden ? '1' : '0')
    }
  }
})
function toggleSidebar() {
  hideSidebar.value = !hideSidebar.value
}
const availableWidth = computed(() => windowWidth.value -
  (hideSidebar.value || isZenModeActive.value || windowWidth.value < 760 ? 0 : sidebarWidth.value))
const stackSource = computed(() => sourceOpen.value && availableWidth.value < 740)
const sourceWidth = computed(() => !sourceOpen.value || stackSource.value ? 0 :
  Math.round(clamp(availableWidth.value * sourceRatio.value, 355, availableWidth.value - 365)))
const inOutline = computed(() => sharedSidebar.value && !!editorComponent.value?.showOutline)
function setSide(outline) {
  if (editorComponent.value) editorComponent.value.showOutline = outline
}
const isFileManagerResizing = ref(false)
const FILE_MANAGER_RESIZE_CLASS = 'file-manager-resize-active'
const appRootStyle = computed(() => ({
  '--app-root-outside-bg': 'color-mix(in srgb, var(--editor-bg) 90%, var(--text-muted) 10%)'
}))
// The fullscreen code reader lives outside the application root.
watch(() => layout.code, mode => {
  document.documentElement.dataset.codeStyle = mode
}, { immediate:true })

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
  const payload = typeof input === 'string' ? { message: input, type: fallbackType } : { ...(input || {}) }
  const candidateType = payload.type || payload.variant || fallbackType
  const type = ['success', 'warning', 'error', 'info'].includes(candidateType) ? candidateType : 'info'
  const message = String(payload.message || '').trim()

  return {
    message,
    type,
    title: payload.title || getAppAlertTitle(type),
    duration: Number.isFinite(payload.duration) ? payload.duration : type === 'error' ? 5200 : 3600
  }
}

function removeAppAlert(id) {
  const timer = appAlertTimers.get(id)
  if (timer) {
    window.clearTimeout(timer)
    appAlertTimers.delete(id)
  }
  appAlerts.value = appAlerts.value.filter(item => item.id !== id)
}

function showAppAlert(input, fallbackType = 'info') {
  const alert = normalizeAppAlert(input, fallbackType)
  if (!alert.message) return

  const item = { ...alert, id: ++appAlertId }
  const nextAlerts = [item, ...appAlerts.value].slice(0, 4)
  const nextIds = new Set(nextAlerts.map(nextItem => nextItem.id))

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


const diskId = ref(null)
const disk = useDiskFiles({
  notify: showAppAlert,
  ask,
  activate: openFileAt,
  resetHistory: id => {
    const doc = disk.documents.find(d => d.id === id)
    if (doc) histories.delete(doc)
  },
  onImages: insertImages,
  beforeClose: async () => {
    if (editorComponent.value?.pendingParagraph()) {
      await ask({ title: '段落还在编辑中', message: '请先应用或取消这段修改，再关闭窗口。', ok: '返回编辑' })
      return false
    }
    return disk.checkClose(disk.documents.map(d => d.id))
  }
})
const catalog = useCatalog(disk)
const historyItems = useReadingHistory(disk.recent)
const currentFile = computed(() => disk.documents.find(d => d.id === diskId.value) || null)
const currentFileId = computed(() => currentFile.value?.id || null)
watch([currentFileId,()=>disk.documents.map(d=>d.id)],([id,ids])=>{
  if(!id || compareId.value===id || !ids.includes(compareId.value))compareId.value=null
})
watch(disk.folder, folder => {
  if (!folder || !currentFile.value) return
  isZenMode.value = false
  hideSidebar.value = false
  setSide(false)
})
const shelf = useExcerptShelf(currentFile,disk.documents,showAppAlert)
const searchableFiles = computed(() => disk.documents)
const displayTabs = computed(() => {
  const entries = disk.documents.map(d => d.entry).filter(Boolean)
  return tabs.value.map(t => {
    const entry = disk.documents.find(d => d.id === t.fileId)?.entry
    return entry ? { ...t, path: entry.path, fileName: fs.entryLabel(entry, entries) } : t
  })
})
const toggleMobile = () => {
  if (window.innerWidth < 760) hideSidebar.value = true
}
function selectDocument(fileId) {
  const doc = disk.documents.find(d => d.id === fileId)
  if (currentFile.value && currentFile.value !== doc) {
    currentFile.value.view = { preview: isPreviewMode.value, full: isFullscreenPreview.value }
  }
  diskId.value = doc?.id || null
  toggleMobile()
}

function changeContent(content) {
  const doc = currentFile.value
  if (doc) disk.edit(doc, content)
}

// Hold handles only, never bring back edits explicitly discarded during close.
const recentlyClosed = []
async function reopenTab() {
  const entry = recentlyClosed.pop()
  if (!entry) return showAppAlert('本次会话还没有关闭过磁盘文档。')
  await disk.open(entry)
}
async function closeTabs(ids) {
  if (!(await disk.checkClose(ids))) return
  const activeClosed = ids.includes(currentFileId.value)
  const closed = ids.map(id => disk.documents.find(d => d.id === id)).filter(d => d?.entry)
  closed.sort((a, b) => Number(a.id === currentFileId.value) - Number(b.id === currentFileId.value))
  recentlyClosed.push(...closed.map(d => d.entry))
  if (recentlyClosed.length > 20) recentlyClosed.splice(0, recentlyClosed.length - 20)
  ids.forEach(id => closeTab(id))
  disk.remove(ids)
  if (activeClosed) {
    if (activeTabId.value) handleTabChange(activeTabId.value)
    else {
      diskId.value = null
      isZenMode.value = false
    }
  }
}

function closeRange(fileId, side) {
  const i = tabs.value.findIndex(t => t.fileId === fileId)
  if (i < 0) return
  closeTabs(
    tabs.value
      .filter((t, j) => !t.isPinned && (side === 'left' ? j < i : side === 'right' ? j > i : j !== i))
      .map(t => t.fileId)
  )
}

const lastSearchQuery = ref(localStorage.getItem(LAST_SEARCH_QUERY_KEY) || '')
const lastSearchLineIndex = ref(-1)
const lastSearchFileId = ref(null)
const histories = new WeakMap()
function historyFor(doc) {
  if (!histories.has(doc)) {
    const history = useEditHistory(() => doc.content, (text, selection) => {
      disk.edit(doc, text)
      nextTick(() => {
        if (doc === currentFile.value) editorComponent.value?.restoreSelection(selection)
      })
    })
    histories.set(doc, history)
  }
  return histories.get(doc)
}

const themeClass = computed(() => `theme-${theme.value}`)

function syncDisplayModeForFile(fileId) {
  const file = searchableFiles.value.find(item => item.id === fileId)
  const hasContent = !!file?.content?.trim()
  isPreviewMode.value = file?.view?.preview ?? hasContent
  isFullscreenPreview.value = file?.view?.full ?? hasContent
  if (!isPreviewMode.value) isZenMode.value = false
}

function handleUpdateContent(content, input) {
  if (currentFile.value && !currentFile.value.guide) {
    const history = historyFor(currentFile.value)
    const atSave = currentFile.value.saved === currentFile.value.content
    changeContent(content)
    history.saveState(content, { ...input, atSave })
  }
}

function handleUndo() {
  if (!currentFile.value) return
  historyFor(currentFile.value).undo()
}

function handleRedo() {
  if (!currentFile.value) return
  historyFor(currentFile.value).redo()
}

function handleTabChange(fileId) {
  if (fileId === currentFileId.value) return
  selectDocument(fileId)
  syncDisplayModeForFile(fileId)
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
  if (!isPreviewMode.value || showCommandPalette.value) {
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
  const currentLine = sameFile ? lastSearchLineIndex.value : direction > 0 ? -1 : Number.POSITIVE_INFINITY
  const targetLine =
    direction > 0
      ? (matches.find(index => index > currentLine) ?? matches[0])
      : ([...matches].reverse().find(index => index < currentLine) ?? matches[matches.length - 1])

  lastSearchFileId.value = file.id
  lastSearchLineIndex.value = targetLine
  openFileAt(file.id, targetLine, query, { rememberQuery: false })
  return true
}

function findPreviewSearchLineIndex(fileId, searchQuery) {
  const file = searchableFiles.value.find(item => item.id === fileId)
  const lines = String(file?.content || '').split('\n')
  const query = String(searchQuery || '')
    .trim()
    .toLowerCase()
  if (!query) return 0

  const directIndex = lines.findIndex(line => line.toLowerCase().includes(query))
  if (directIndex >= 0) return directIndex

  const queryWithoutExtension = query.replace(/\.(md|markdown|txt)$/i, '')
  if (queryWithoutExtension && queryWithoutExtension !== query) {
    const nameIndex = lines.findIndex(line => line.toLowerCase().includes(queryWithoutExtension))
    if (nameIndex >= 0) return nameIndex
  }

  return 0
}

function openFileAt(fileId, lineIndex = null, searchQuery = '', options = {}) {
  if (!fileId) return

  const switching = currentFileId.value !== fileId
  // Only commit a return point once the destination has opened successfully.
  if (options.visit && (switching || Number.isFinite(lineIndex))) rememberVisit()
  selectDocument(fileId)
  if (switching) syncDisplayModeForFile(fileId)

  const hasLineIndex = Number.isFinite(lineIndex)
  const shouldHighlightPreview = isPreviewMode.value && String(searchQuery || '').trim()

  if (!hasLineIndex && !shouldHighlightPreview && options.rememberQuery !== false) {
    rememberSearchQuery(searchQuery, fileId, -1)
  }

  if (hasLineIndex || shouldHighlightPreview) {
    const scrollInPreview = isPreviewMode.value
    const targetLineIndex = hasLineIndex ? lineIndex : findPreviewSearchLineIndex(fileId, searchQuery)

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
        if (currentFileId.value !== fileId) return
        if (scrollInPreview) {
          editorComponent.value?.scrollPreviewToLine?.(targetLineIndex, searchQuery, options.column)
        } else {
          editorComponent.value?.scrollToLine?.(targetLineIndex, options.column, searchQuery)
        }
      }, 0)
    })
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
  if (files.length === 0 || document.querySelector('dialog[open]')) return
  try {
    const drops = items
      .filter(i => i.kind === 'file')
      .map(i => i.getAsFileSystemHandle?.()?.catch(() => null))
    const handles = await Promise.all(drops)
    const images = []
    for (const [index, file] of files.entries()) {
      const handle = handles[index]
      if (imageFile.test(file.name)) images.push({ file, handle })
      else if (handle) await disk.open(fs.webEntry(handle))
      else if (textFile.test(file.name)) {
        const doc = disk.newFile(
          { name: file.name, ...decodeDocument(new Uint8Array(await file.arrayBuffer())) },
          true
        )
        doc.name = file.name
        showAppAlert('此文件以副本打开，请另存为。', 'warning')
      } else throw new Error('请选择 Markdown、文本或图片。')
    }
    if (images.length) await insertImages(images)
  } catch (error) {
    disk.report(error)
  }
}

const commandPaletteCommands = computed(() => [
  { id: 'command:open', title: '打开磁盘文件', hint: 'Ctrl+O', group: '磁盘', tags: ['open'] },
  { id: 'command:folder', title: '打开文件夹', hint: 'Ctrl+Shift+O', group: '磁盘', tags: ['folder'] },
  { id: 'command:newDisk', title: '新建磁盘文档', hint: 'Ctrl+N', group: '磁盘' },
  { id: 'command:reopen', title: '重新打开关闭的文档', hint: 'Ctrl+Shift+T', group: '磁盘' },
  { id: 'command:save', title: '保存到磁盘', hint: 'Ctrl+S', group: '磁盘' },
  { id: 'command:saveAs', title: '另存为', hint: 'Ctrl+Shift+S', group: '磁盘' },
  ...(fs.desktop && currentFile.value
    ? [{ id: 'command:pin', title: '切换窗口置顶', hint: 'Ctrl+Alt+T', group: '系统' }]
    : []),
  {
    id: 'command:insertMermaid',
    title: '插入 Mermaid 图表',
    hint:
      !currentFile.value || currentFile.value.guide
        ? '在新文档中插入'
        : isFullscreenPreview.value
          ? '在文末插入'
          : '在光标处插入',
    tags: ['流程图', '时序图', '模板'],
    group: '编辑'
  },
  { id: 'command:guide', title: '使用指南', hint: '打开内置帮助', group: '阅读' },
  {
    id: 'command:migrate',
    title: '迁移旧版笔记为 Markdown',
    hint: '导出本机旧笔记或 JSON 备份为 ZIP',
    group: '磁盘'
  },
  {
    id: 'command:togglePreview',
    title: '切换编辑/预览',
    hint: '切换编辑与预览模式（Alt+V）',
    group: '阅读',
    tags: ['preview']
  },
  {
    id: 'command:toggleSplit',
    title: '切换分栏',
    hint: '切换左右分栏模式（Alt+S）',
    group: '阅读',
    tags: ['split']
  },
  {
    id: 'command:toggleReadingFocus',
    title: '切换聚焦阅读',
    hint: '突出当前段落，J / K 逐段阅读（Alt+R）',
    group: '阅读',
    tags: ['focus', '聚焦阅读模式']
  },
  {
    id: 'command:toggleZen',
    title: '切换禅模式',
    hint: '进入/退出禅模式（Alt+Z）',
    group: '阅读',
    tags: ['zen']
  },
  {
    id: 'command:toggleOutline',
    title: '切换文档大纲',
    hint: '显示或隐藏文档大纲',
    group: '阅读',
    tags: ['outline']
  },
  {
    id: 'command:openCommandPalette',
    title: '打开全局入口',
    hint: '搜索命令、文件、正文和章节（Ctrl/Cmd+K 或 Alt+G）',
    group: '系统',
    tags: ['command', 'search']
  },
  ...THEME_OPTIONS.map(item => ({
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

  if (id === 'command:pin') toggleWindowPin()
  else if (id === 'command:open') openDisk('file')
  else if (id === 'command:folder') openDisk('folder')
  else if (id === 'command:newDisk') newDisk()
  else if (id === 'command:reopen') reopenTab()
  else if (id === 'command:save') handleSave()
  else if (id === 'command:saveAs') handleSaveAs()
  else if (id === 'command:insertMermaid') {
    if (!currentFile.value || currentFile.value.guide) newDisk()
    nextTick(() => editorComponent.value?.insertDiagram())
  } else if (id === 'command:guide') disk.guide()
  else if (id === 'command:migrate') migrateNotes(ask).catch(disk.report)
  else if (id === 'command:togglePreview') {
    handleTogglePreviewMode()
  } else if (id === 'command:toggleSplit') {
    handleToggleSplitMode()
  } else if (id === 'command:toggleReadingFocus') {
    toggleReadingFocus()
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

function handleCommandPaletteOpenFile({ fileId, lineIndex, query, entry, column }) {
  if (entry) visit({ entry, line: lineIndex, query, column })
  else openFileAt(fileId || currentFileId.value, lineIndex, query, { column, visit: true })
  showCommandPalette.value = false
}

const togglePreviewMode = () => {
  isPreviewMode.value = !isPreviewMode.value
  if (!isPreviewMode.value) {
    isFullscreenPreview.value = false
    isZenMode.value = false
    nextTick(()=>editorRef.value?.focus({preventScroll:true}))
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
  nextTick(()=>editorRef.value?.focus({preventScroll:true}))
}

function toggleReadingFocus() {
  if (!currentFile.value || showPreviewHelp.value) return
  if (!isPreviewMode.value) {
    isPreviewMode.value = true
    isFullscreenPreview.value = true
    readingFocus.value = true
  } else {
    readingFocus.value = !readingFocus.value
  }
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
  if (!isPreviewMode.value || showCommandPalette.value) {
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
    if (editorComponent.value?.dismissReadingTool()) return true
    if (readingFocus.value && !showThemePicker.value) readingFocus.value = false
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

// Each splitter uses its own container, including when the excerpt shelf is open.
// Sample only the latest pointer position per frame and persist once on release.
let stopResize
function startResize(event, sidebar = false) {
  if (event.button !== 0 || !event.isPrimary) return
  event.preventDefault()
  stopResize?.()
  const handle = event.currentTarget
  const { left, width } = handle.parentElement.getBoundingClientRect()
  if (!width) return
  const resizing = sidebar ? isFileManagerResizing : isResizing
  const initialWidth = sidebarWidth.value
  const resizingOutline=sidebar===true && inOutline.value
  resizing.value = true
  document.body.classList.add(FILE_MANAGER_RESIZE_CLASS)
  handle.setPointerCapture(event.pointerId)
  let frame, offset
  function apply() {
    frame = null
    if (sidebar === 'compare') {
      compareRatio.value=clamp((width-offset)/availableWidth.value,.25,.75)
    } else if (sidebar === 'source') {
      sourceRatio.value = clamp((width - offset) / availableWidth.value, .25, .75)
    } else if(resizingOutline){
      sharedOutlineWidth.value=Math.round(clamp(offset,226,Math.min(520,width-220)))
    } else if (sidebar) {
      customSidebarWidth.value = true
      fileManagerWidth.value = Math.round(Math.max(226, Math.min(520, width - 220, offset)))
    }
    else splitPosition.value = Math.max(20, Math.min(80, offset / width * 100))
  }
  function move(e) {
    offset = e.clientX - left
    if (!frame) frame = requestAnimationFrame(apply)
  }
  function finish() {
    if (frame) {
      cancelAnimationFrame(frame)
      apply()
    }
    resizing.value = false
    document.body.classList.remove(FILE_MANAGER_RESIZE_CLASS)
    handle.removeEventListener('pointermove', move)
    handle.removeEventListener('lostpointercapture', finish)
    window.removeEventListener('blur', finish)
    stopResize = null
    if(resizingOutline){
      if(sharedOutlineWidth.value)localStorage.setItem('mdv-shared-outline-width',String(sharedOutlineWidth.value))
    } else if (sidebar === true && initialWidth !== fileManagerWidth.value) {
      localStorage.setItem('fileManagerWidth', String(fileManagerWidth.value))
    }
  }
  stopResize = finish
  handle.addEventListener('pointermove', move)
  handle.addEventListener('lostpointercapture', finish)
  window.addEventListener('blur', finish)
}

async function openDisk(mode) {
  const previous = disk.folder.value
  await disk.choose(mode)
  if (mode === 'folder' && disk.folder.value !== previous && !currentFile.value) hideSidebar.value = false
}

function newDisk() {
  disk.newFile()
}
function handleSave() {
  disk.save(currentFile.value)
}
function handleSaveAs() {
  disk.save(currentFile.value, { as: true })
}

const backStack = shallowReactive([]), forwardStack = shallowReactive([])
function visitHint(stack) {
  for (let i=stack.length-1; i>=0; i--) {
    const {id,position} = stack[i]
    const doc = disk.documents.find(d => d.id === id)
    if (doc) return [doc.name,position.id,position.ratio != null ? Math.round(position.ratio*100)+'%' : ''].filter(Boolean).join(' · ')
  }
  return ''
}
const previousVisit = computed(() => visitHint(backStack))
const nextVisit = computed(() => visitHint(forwardStack))
const returnVisible=ref(false)
let returnTimer
function clearReturn(){
  clearTimeout(returnTimer)
  returnVisible.value=false
}
onUnmounted(clearReturn)
function rememberVisit() {
  clearReturn()
  returnVisible.value=true
  returnTimer=setTimeout(clearReturn,5600)
  const doc = currentFile.value
  if (!doc) return
  editorComponent.value?.savePosition()
  backStack.push({ id: doc.id, position: { ...doc.position } })
  if (backStack.length > 100) backStack.shift()
  forwardStack.length = 0
}
function navigate(e) {
  if (!e.altKey || e.isComposing || document.querySelector('dialog[open]')) return
  if (fs.desktop && e.ctrlKey && e.key.toLowerCase() === 't') {
    e.preventDefault()
    toggleWindowPin()
    return
  }
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
  e.preventDefault()
  travel(e.key === 'ArrowLeft')
}
function travel(back) {
  clearReturn()
  const [from, to] = back ? [backStack, forwardStack] : [forwardStack, backStack]
  while (from.length) {
    const item = from.pop()
    const doc = disk.documents.find(d => d.id === item.id)
    if (!doc) continue
    editorComponent.value?.savePosition()
    if (currentFile.value) to.push({ id: currentFileId.value, position: { ...currentFile.value.position } })
    doc.position = item.position
    if (currentFileId.value === doc.id) editorComponent.value?.restoreVisit()
    else handleTabChange(doc.id)
    break
  }
}
function visit(item) {
  return disk.open(item.entry, { line: item.line, query: item.query, column: item.column, visit: true })
}
async function openLink(href, wiki = false, action = 'open') {
  const doc = currentFile.value
  const reveal = action === 'reveal'
  const target = !reveal && !wiki && sourceTarget(href)
  if (target) return sourcePane.value.open(target)
  try {
    if (reveal && !wiki) {
      const entry = await fs.localLinkEntry(doc?.entry, localFileTarget(href))
      return await fs.revealLink(entry)
    }
    const result = reveal ? await catalog.locate(doc, href, wiki) : await catalog.resolve(doc, href, wiki)
    if (doc !== currentFile.value) return
    if (result.choices) {
      for (const entry of result.choices) {
        const answer = await ask({ title: '选择同名文档', message: entry.path, ok: reveal ? '显示位置' : '打开', other: '下一个' })
        if (answer === 'cancel') return
        if (answer === 'ok') {
          if (reveal) return await fs.revealLink(entry)
          const precise = await catalog.resolve({ entry }, '#' + encodeURIComponent(result.anchor), false)
          return visit(precise)
        }
      }
    } else if (reveal) await fs.revealLink(result.entry)
    else visit(result)
  } catch (error) {
    if (reveal) return showAppAlert('无法定位文件 · ' + (error.message || error), 'error')
    disk.report(error)
  }
}

async function insertImages(images) {
  const doc = currentFile.value
  const input = isFullscreenPreview.value ? null : editorRef.value || splitEditorRef.value
  if (!doc?.entry || !input) return showAppAlert('请先保存文档，并进入编辑或分栏模式再拖入图片。', 'warning')
  const { selectionStart, selectionEnd } = input
  const original = doc.content
  const links = []
  try {
    for (const image of images) {
      const { name, url } = await fs.insertImage(doc.entry, image)
      links.push('![' + name.replace(/[\[\]\\]/g, '') + '](' + url + ')')
    }
    if (doc !== currentFile.value || doc.content !== original || !input.isConnected) {
      return showAppAlert('文档已改变，请手动插入 ' + links.join(' '), 'warning')
    }
    input.setRangeText(links.join('\n'), selectionStart, selectionEnd, 'end')
    handleUpdateContent(input.value)
  } catch (error) {
    disk.report(error)
  }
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
  } catch (error) {
    disk.report(error)
  }
}

useKeyboardShortcuts({
  blocked: () => showCommandPalette.value || showThemePicker.value,
  onSave: handleSave,
  onSaveAs: handleSaveAs,
  onOpen: () => openDisk('file'),
  onOpenFolder: () => openDisk('folder'),
  onNewFile: newDisk,
  onReopen: reopenTab,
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
    hideSidebar.value = false
    if (sharedSidebar.value) setSide(false)
    nextTick(() => explorer.value?.focusSearch())
  },
  onUndo: handleUndo,
  onRedo: handleRedo,
  onTogglePreviewMode: handleTogglePreviewMode,
  onToggleSplitMode: handleToggleSplitMode,
  onToggleZenMode: handleToggleZenMode,
  onToggleReadingFocus: toggleReadingFocus,
  onToggleOutline: handleToggleOutline,
  onToggleTheme: toggleTheme,
  onTogglePrevTheme: toggleThemePrevious,
  onOpenCommandPalette: handleOpenCommandPalette,
  onRepeatSearch: handleRepeatSearch,
  onPreviewVimKey: handlePreviewVimKey,
  onPreviewVimKeyUp: handlePreviewVimKeyUp,
  onEscape: event => {
    if (showCommandPalette.value) {
      showCommandPalette.value = false
      return
    }
    if (showPreviewHelp.value) {
      showPreviewHelp.value = false
      return
    }
    if (readingFocus.value && isPreviewMode.value && event.target?.classList.contains('editor-textarea')) {
      readingFocus.value = false
      return
    }
    if (isZenMode.value) {
      isZenMode.value = false
    }
  }
})

function onResize() {
  windowWidth.value = window.innerWidth
  if (window.innerWidth >= 760) drawerHidden.value = true
}

onMounted(() => {
  window.addEventListener('keydown', navigate)
  window.addEventListener('resize', onResize)
  window.addEventListener('dragenter', handleExternalFileDragEnter, true)
  window.addEventListener('dragover', handleExternalFileDragOver, true)
  window.addEventListener('dragleave', handleExternalFileDragLeave, true)
  window.addEventListener('drop', handleExternalFileDrop, true)
  window.addEventListener('blur', resetExternalFileDrag)
})

onUnmounted(() => {
  window.removeEventListener('keydown', navigate)
  window.removeEventListener('resize', onResize)
  stopResize?.()
  window.removeEventListener('dragenter', handleExternalFileDragEnter, true)
  window.removeEventListener('dragover', handleExternalFileDragOver, true)
  window.removeEventListener('dragleave', handleExternalFileDragLeave, true)
  window.removeEventListener('drop', handleExternalFileDrop, true)
  window.removeEventListener('blur', resetExternalFileDrag)
  appAlertTimers.forEach(timer => window.clearTimeout(timer))
  appAlertTimers.clear()
})

watch(
  () => [currentFile.value, currentFile.value?.name],
  ([file]) => {
    if (file) openTab(file)
  },
  { immediate: true }
)
watch(
  () => [currentFile.value?.name, currentFile.value?.content !== currentFile.value?.saved],
  ([name, changed]) => {
    const title = name ? (changed ? '● ' : '') + name + ' · MDViewer' : 'MDViewer'
    document.title = title
    if (fs.desktop) getCurrentWindow().setTitle(title).catch(disk.report)
  },
  { immediate: true }
)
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

.stack-source > .editor-wrapper { height:48%; min-height:0 }
.compare-pane{display:flex;flex:none;flex-direction:column;min-width:0;min-height:0;background:var(--preview-bg);border-left:1px solid var(--border-color);color:var(--text-primary)}
.compare-pane header{display:flex;align-items:center;gap:9px;min-height:42px;padding:0 12px;border-bottom:1px solid var(--border-color);font-size:13px}
.compare-pane header strong{flex:1;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.compare-pane header button{padding:6px;border-radius:6px}
.compare-pane header button:hover{background:var(--reading-tint);color:var(--reading-accent)}
.compare-pane .read-block{padding:24px;flex:1;overscroll-behavior:contain}
.app-viewport-shell>.editor-wrapper{position:relative}
.compare-drop{position:absolute;right:0;top:42px;bottom:0;width:48%;z-index:80;display:flex;align-items:center;justify-content:center;gap:10px;background:color-mix(in srgb,var(--menu-bg) 92%,transparent);border:2px dashed var(--reading-accent);color:var(--reading-accent);border-radius:14px}
.return-float{position:absolute;bottom:48px;left:50%;transform:translateX(-50%);z-index:10;display:flex;align-items:center;gap:6px;white-space:nowrap;padding:7px 13px;background:var(--menu-bg);color:var(--reading-accent);border:1px solid var(--accent-line);border-radius:20px;font-size:13px;box-shadow:var(--dialog-shadow)}
.stack-source > .compare-pane,.stack-source > .source-pane {
  position:absolute; bottom:0; right:0; height:52%; border-top:1px solid var(--border-color-strong);
}
.app-root .app-viewport-shell > .source-resize { width:8px; margin-inline:-4px }

.file-manager-wrapper {
  flex-shrink: 0;
  animation: slide-in .16s ease-out;
}
@keyframes slide-in {
  from { opacity: .55; transform: translateX(-10px) }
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
  overflow:auto;
  padding:48px 22px;
}

.empty-theme,.empty-sidebar {
  position: absolute;
  top: 12px;
  padding: 8px;
  border-radius: 8px;
  color: var(--text-muted);
}

.empty-theme {right:14px}
.empty-sidebar {left:14px}
.empty-theme:hover,.empty-sidebar:hover {
  background: var(--hover-bg);
  color: var(--brand);
}

.empty-content {
  margin:auto;
  container-type:inline-size;
  width:min(100%,560px);
  min-width:0;
  animation: fadeInScale .2s ease-out;
}

.empty-title { display:flex;align-items:center;gap:12px;font-size:27px;font-weight:650;letter-spacing:-.03em;color:var(--heading) }
.empty-desc { color:var(--text-secondary);margin-top:10px }
.empty-hint {display:flex;align-items:center;gap:8px;margin-top:24px;color:var(--text-secondary);font-size:13px}
.empty-hint:hover {color:var(--reading-accent)}

.empty-kbd {
  padding:2px 6px;border-radius:5px;font-size:12px;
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
