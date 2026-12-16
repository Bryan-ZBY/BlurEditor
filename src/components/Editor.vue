<template>
  <div class="editor-container" :class="{ 'is-dark': isDark, 'zen-mode': isZenMode && isPreviewMode }">
    <Transition name="fade-scale">
      <button
        v-if="isZenMode && isPreviewMode"
        type="button"
        class="zen-exit-floating-btn"
        title="退出禅模式"
        aria-label="退出禅模式"
        @click="toggleZenMode"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 9H4m0 0v5m0-5l6 6m5-6h5m0 0v5m0-5l-6 6"/>
        </svg>
        <span>退出禅模式</span>
      </button>
    </Transition>

    <div class="editor-main">
      <!-- 编辑区域容器 -->
      <div class="editor-area">
        <!-- 顶部工具栏 -->
        <div v-if="!isZenMode" class="top-bar" @keydown.esc="showPreviewSettings = showExportMenu = false">
          <div class="top-bar-left">
            <button class="icon-btn" title="切换侧栏  Ctrl+B" aria-label="切换侧栏" @click="emit('toggleSidebar')"><PanelLeft /></button>
            <span v-if="currentFile" class="filename" :title="currentFile.entry?.path || currentFile.name">
              {{ currentFile.name }}
            </span>
          </div>
          <div class="top-bar-right">
            <button class="icon-btn save-action" :disabled="currentFile.saving" @click="emit('save')" title="保存到磁盘  Ctrl+S" aria-label="保存到磁盘"><Save /></button>
            <button class="icon-btn" @click="find" title="查找  Ctrl+F" aria-label="查找"><Search /></button>
            <!-- 大纲切换 -->
            <button
              @click="showOutline = !showOutline"
              class="icon-btn"
              :class="{ active: showOutline }"
              :title="showOutline ? '关闭大纲' : '显示大纲'"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h7"/>
              </svg>
            </button>
            <!-- 导出 -->
            <div class="export-wrapper">
              <button
                @click="showExportMenu = !showExportMenu"
                class="icon-btn"
                :class="{ active: showExportMenu }"
                :aria-expanded="showExportMenu"
                title="导出"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                </svg>
              </button>
              <Transition name="menu">
                <div v-if="showExportMenu" class="export-menu">
                  <button class="export-item" @click="showExportMenu = false; emit('saveAs')"><SaveAs />另存为…</button>
                  <div class="export-divider"></div>
                  <div class="export-item" @click="handleExport('md')">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                    </svg>
                    <span>导出 Markdown</span>
                  </div>
                  <div class="export-item" @click="handleExport('txt')">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16"/>
                    </svg>
                    <span>导出 TXT 文件</span>
                  </div>
                  <div class="export-item" @click="handleExport('richtext')">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
                    </svg>
                    <span>导出富文本</span>
                  </div>

                  <div class="export-divider"></div>
                  <div class="export-item" @click="handleExport('html')">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"/>
                    </svg>
                    <span>导出 HTML</span>
                  </div>
                  <div class="export-divider"></div>
                  <div class="export-item" @click="handleExport('workspace')">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/>
                      <path stroke-linecap="round" stroke-linejoin="round" d="M3.3 7L12 12l8.7-5M12 22V12"/>
                    </svg>
                    <span>导出工作区备份</span>
                  </div>
                </div>
              </Transition>
            </div>
            <button
              class="icon-btn"
              aria-label="外观主题"
              aria-haspopup="dialog"
              :title="`外观主题 · ${resolveTheme(theme).title}    Alt+L / Alt+N`"
              @click="emit('open-themes')"
            >
              <Palette />
            </button>
            <!-- 分栏切换 -->
            <button
              @click="toggleSplitMode"
              class="icon-btn"
              :class="{ active: !isFullscreenPreview && isPreviewMode }"
              title="切换分栏  Alt+S"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="7" height="18" rx="1"/>
                <rect x="14" y="3" width="7" height="18" rx="1"/>
                <line x1="12" y1="3" x2="12" y2="21"/>
              </svg>
            </button>
            <button
              @click="showPreviewSettings = !showPreviewSettings"
              class="icon-btn preview-settings-btn"
              :class="{ active: showPreviewSettings }"
              :aria-expanded="showPreviewSettings"
              title="预览设置"
            >
              <span class="zen-btn-icon">Aa</span>
            </button>
            <div v-if="showPreviewSettings" class="preview-settings">
              <div class="setting-group">
                <label>字体</label>
                <button @click="setFontFamily('system')" :class="{ active: previewFont === 'system' }">默认</button>
                <button @click="setFontFamily('serif')" :class="{ active: previewFont === 'serif' }">衬线</button>
                <button @click="setFontFamily('kai')" :class="{ active: previewFont === 'kai' }">楷体</button>
                <button @click="setFontFamily('mono')" :class="{ active: previewFont === 'mono' }">等宽</button>
              </div>
              <div class="setting-group">
                <label>字号</label>
                <button @click="setFontSize('14')" :class="{ active: previewFontSize === '14' }">14</button>
                <button @click="setFontSize('15')" :class="{ active: previewFontSize === '15' }">15</button>
                <button @click="setFontSize('16')" :class="{ active: previewFontSize === '16' }">16</button>
                <button @click="setFontSize('17')" :class="{ active: previewFontSize === '17' }">17</button>
                <button @click="setFontSize('18')" :class="{ active: previewFontSize === '18' }">18</button>
              </div>
              <div class="setting-group">
                <label>行高</label>
                <button @click="setLineHeight('1.35')" :class="{ active: previewLineHeight === '1.35' }">1.35</button>
                <button @click="setLineHeight('1.55')" :class="{ active: previewLineHeight === '1.55' }">1.55</button>
                <button @click="setLineHeight('1.75')" :class="{ active: previewLineHeight === '1.75' }">1.75</button>
                <button @click="setLineHeight('1.95')" :class="{ active: previewLineHeight === '1.95' }">1.95</button>
              </div>
              <div class="setting-group">
                <label>页面宽度 {{ previewPageWidth }}%</label>
                <input
                  type="range"
                  min="40"
                  max="100"
                  step="1"
                  v-model="previewPageWidth"
                  @change="commitPreviewPageWidth"
                  class="setting-slider"
                />
              </div>
              <div class="setting-group setting-group-toggle">
                <label>{{ isDark ? '文字质感' : '文字阴影' }}</label>
                <label class="toggle-switch">
                  <input type="checkbox" v-model="previewTextShadowEnabled" :aria-label="isDark ? '文字质感' : '文字阴影'" />
                  <span class="toggle-track">
                    <span class="toggle-thumb"></span>
                  </span>
                </label>
              </div>
              <div class="setting-group shadow-strength-group" :class="{ disabled: !previewTextShadowEnabled }">
                <label>{{ isDark ? '质感强度' : '阴影强度' }}</label>
                <button
                  v-for="level in PREVIEW_TEXT_SHADOW_LEVELS"
                  :key="level"
                  @click="setPreviewTextShadowLevel(level)"
                  :class="{ active: previewTextShadowLevel === level }"
                  :disabled="!previewTextShadowEnabled"
                >
                  {{ level }}
                </button>
              </div>
            </div>
            <button
              v-if="isPreviewMode"
              @click="toggleZenMode"
              class="icon-btn"
              :class="{ active: isZenMode }"
              title="Zen mode"
            >
              <span class="zen-btn-icon">Z</span>
            </button>
            <button
              @click="$emit('openPreviewHelp')"
              class="icon-btn"
              title="快捷键帮助"
            >
              <span class="zen-btn-icon">?</span>
            </button>
            <!-- 预览切换 -->
            <button
              @click="togglePreviewMode"
              class="preview-btn"
              :aria-label="isPreviewMode ? '编辑' : '预览'"
            >
              <Transition name="spin" mode="out-in">
                <svg v-if="!isPreviewMode" key="edit" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                  <path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
                </svg>
                <svg v-else key="preview" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                </svg>
              </Transition>
              <span>{{ isPreviewMode ? '编辑' : '预览' }}</span>
            </button>
          </div>
        </div>

        <div v-if="currentFile.external" class="conflict-strip" role="alert">
          <AlertTriangle :size="16" />{{ currentFile.external }}
          <button @click="emit('reload')">重新加载</button><button @click="emit('saveAs')">另存为</button>
        </div>
        <form v-if="showFind" class="find-strip" @submit.prevent="findNext(1)" @keydown.esc.stop.prevent="hideFind">
          <Search :size="15" />
          <input ref="findInput" v-model="needle" placeholder="查找当前文档" aria-label="查找当前文档" @keydown.shift.enter.prevent="findNext(-1)" />
          <span>{{ count }} 处</span>
          <button type="button" title="上一处" @click="findNext(-1)"><ChevronUp /></button>
          <button title="下一处"><ChevronDown /></button>
          <button type="button" title="关闭查找" @click="hideFind"><X /></button>
        </form>
        <div class="editor-content" @paste="paste" @keyup="updateCursor" @click="updateCursor">
          <Transition name="crossfade" mode="out-in" @after-enter="handleEditorViewAfterEnter">
            <div v-if="!isPreviewMode" class="editor-wrapper" key="editor">
              <textarea
                :value="content"
                ref="editorRef"
                class="editor-textarea custom-scrollbar"
                placeholder="请在此输入 Markdown 内容..."
                @input="handleInput"
                spellcheck="false"
                autocorrect="off"
                autocapitalize="off"
              ></textarea>
            </div>

            <div v-else class="preview-container" key="preview">
              <div
                v-show="!isFullscreenPreview"
                class="split-editor-wrapper"
                :style="{ width: splitPosition + '%' }"
              >
                <textarea
                  :value="content"
                  ref="splitEditorRef"
                  class="editor-textarea split no-scrollbar"
                  placeholder="请在此输入 Markdown 内容..."
                  @input="handleInput"
                  @scroll="syncPreviewScroll"
                  spellcheck="false"
                  autocorrect="off"
                  autocapitalize="off"
                ></textarea>
              </div>

              <div
                v-show="!isFullscreenPreview"
                class="resize-handle"
                :class="{ resizing: isResizing }"
                @mousedown="startResize"
              >
                <div class="resize-indicator"></div>
                <div class="resize-glow"></div>
              </div>

              <div
                class="preview-wrapper markdown-preview"
                :class="{ fullscreen: isFullscreenPreview }"
                :style="previewAreaStyle"
              >
                <div
                  ref="previewRef"
                  class="preview-content custom-scrollbar"
                  tabindex="0"
                  aria-label="Markdown 预览"
                  :key="currentFile.id"
                  @click="previewClick"
                  v-html="previewContent"
                  :style="previewTypographyStyle"
                  @wheel="handlePreviewWheel"
                  @scroll="handlePreviewScroll"
                ></div>
              </div>
            </div>
          </Transition>
        </div>
      </div>

      <!-- 文档大纲 -->
      <DocumentOutline
        v-if="showOutline"
        :content="content"
        :is-dark="isDark"
        :active-heading-id="activeHeadingId"
        @scrollToHeading="handleScrollToHeading"
      />
    </div>

    <footer v-if="!isZenMode" class="document-status">
      <component :is="currentFile.isDisk ? HardDrive : Library" :size="14" />
      <span class="status-path" :title="currentFile.entry?.path">{{ currentFile.isDisk ? currentFile.entry?.path || '新建文档' : '工作区 · 浏览器本地存储' }}</span>
      <span v-if="!isFullscreenPreview && cursor" class="cursor">{{ cursor }}</span>
      <span>{{ fileStats.characters }} 字符</span><span class="lines">{{ fileStats.lines }} 行</span>
      <span v-if="currentFile.isDisk">{{ currentFile.encoding }} · {{ currentFile.eol === '\r\n' ? 'CRLF' : currentFile.eol === '\r' ? 'CR' : 'LF' }}</span>
      <button v-if="currentFile.isDisk" :class="{ unsaved: currentFile.content !== currentFile.saved }" @click="emit('save')">
        {{ currentFile.saving ? '保存中…' : currentFile.external || (!currentFile.entry || currentFile.content !== currentFile.saved ? '未保存' : '已写入磁盘') }}
      </button>
      <button @click="emit('saveAs')">另存为…</button>
    </footer>
    <!-- Mermaid 全屏查看器 -->
    <Transition name="fade-scale">
      <div
        v-if="mermaidViewer.open"
        class="mermaid-viewer"
        :class="{ panning: mermaidViewer.panning }"
        @wheel="handleMermaidViewerWheel"
        @pointerdown="handleMermaidViewerPointerDown"
        @pointermove="handleMermaidViewerPointerMove"
        @pointerup="handleMermaidViewerPointerUp"
        @pointercancel="handleMermaidViewerPointerUp"
        @click="handleMermaidViewerClick"
        @dblclick="handleMermaidViewerDblClick"
      >
        <div ref="mermaidViewerStageRef" class="mermaid-viewer-stage">
          <div
            ref="mermaidViewerHostRef"
            class="mermaid-viewer-host"
            :style="mermaidViewerHostStyle"
          ></div>
        </div>

        <div class="mermaid-viewer-hint">滚轮缩放 · 拖拽移动 · 双击复位 · Esc 关闭</div>

        <div class="mermaid-viewer-toolbar" @pointerdown.stop @dblclick.stop>
          <button type="button" class="mv-btn" title="缩小" @click="zoomMermaidViewerStep(1 / 1.25)">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 12h14"/></svg>
          </button>
          <button type="button" class="mv-zoom-label" title="点击复位缩放" @click="fitMermaidViewer">
            {{ Math.round(mermaidViewer.scale * 100) }}%
          </button>
          <button type="button" class="mv-btn" title="放大" @click="zoomMermaidViewerStep(1.25)">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 5v14M5 12h14"/></svg>
          </button>
          <span class="mv-divider"></span>
          <button type="button" class="mv-btn" title="适配窗口" @click="fitMermaidViewer">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3"/></svg>
          </button>
        </div>

        <button
          type="button"
          class="mermaid-viewer-close"
          title="关闭 (Esc)"
          @pointerdown.stop
          @click.stop="closeMermaidViewer"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted, watch, nextTick, getCurrentInstance } from 'vue'
import { marked } from 'marked'
import hljs from 'highlight.js'
import { diagramTheme } from '../utils/diagramTheme.js'
import mermaid from 'mermaid'
import { useOutlineParser } from '../composables/useOutlineParser.js'

import { resolveTheme } from '../composables/useTheme.js'
import { PanelLeft, Palette, Save, FileOutput as SaveAs, Search, AlertTriangle, ChevronUp, ChevronDown, X, HardDrive, Library } from '@lucide/vue'
import { cleanHtml } from '../services/preview.js'
import * as fs from '../services/disk.js'
import { imageFile } from '../services/documentCodec.js'
import DocumentOutline from './DocumentOutline.vue'

import { exportAsMarkdown, exportAsHTML, exportAsPlainText, copyAsRichText } from '../utils/exportUtils.js'

const props = defineProps({
  content: String,
  currentFile: Object,
  isPreviewMode: Boolean,
  isFullscreenPreview: Boolean,
  isZenMode: Boolean,
  splitPosition: Number,
  isResizing: Boolean,
  isDark: Boolean,
  theme: { type: String, required: true },
  previewPageWidth: { type: Number, default: 80 }
})

const emit = defineEmits([
  'update:content',
  'togglePreviewMode',
  'toggleFullscreenPreview',
  'exitPreviewMode',
  'toggleZenMode',
  'startResize',
  'open-themes',
  'save', 'saveAs', 'toggleSidebar', 'openLink', 'reload', 'pasteImage',
  'exportWorkspace',
  'openPreviewHelp',
  'notify',
  'update:previewPageWidth'
])

const editorRef = ref(null)
const splitEditorRef = ref(null)
const previewRef = ref(null)
const isSyncing = ref(false)

const showOutline = ref(false)
const showExportMenu = ref(false)
const showPreviewSettings = ref(false)
const PREVIEW_FONT_KEY = 'blur_editor_preview_font'
const PREVIEW_FONT_SIZE_KEY = 'blur_editor_preview_font_size'
const PREVIEW_LINE_HEIGHT_KEY = 'blur_editor_preview_line_height'
const FONT_FAMILY_OPTIONS = {
  system: "'SF Pro Text', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif",
  serif: "fangsong, 'FangSong', STFangSong, 'STFangsong', serif",
  kai: "'Kaiti SC', 'KaiTi', 'STKaiti', '楷体', '楷体_GB2312', serif",
  mono: "'SF Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace"
}
const FONT_SIZE_OPTIONS = ['14', '15', '16', '17', '18']
const LINE_HEIGHT_OPTIONS = ['1.35', '1.55', '1.75', '1.95']
const normalizePreviewFont = (font) => (
  Object.prototype.hasOwnProperty.call(FONT_FAMILY_OPTIONS, font) ? font : 'system'
)
const normalizePreviewFontSize = (size) => (
  FONT_SIZE_OPTIONS.includes(String(size)) ? String(size) : '16'
)
const normalizePreviewLineHeight = (height) => (
  LINE_HEIGHT_OPTIONS.includes(String(height)) ? String(height) : '1.75'
)
const previewFont = ref(normalizePreviewFont(localStorage.getItem(PREVIEW_FONT_KEY)))
const previewFontSize = ref(normalizePreviewFontSize(localStorage.getItem(PREVIEW_FONT_SIZE_KEY)))
const previewLineHeight = ref(normalizePreviewLineHeight(localStorage.getItem(PREVIEW_LINE_HEIGHT_KEY)))
const PREVIEW_TEXT_SHADOW_ENABLED_KEY = 'blur_editor_preview_text_shadow_enabled'
const PREVIEW_TEXT_SHADOW_LEVEL_KEY = 'blur_editor_preview_text_shadow_level'
const PREVIEW_TEXT_SHADOW_LEVELS = [1, 2, 3, 4, 5, 6, 7]
const DEFAULT_PREVIEW_TEXT_SHADOW_LEVEL = 3
const PREVIEW_SHADOW_NONE_STYLE = {
  '--preview-text-shadow': 'none',
  '--preview-heading-shadow': 'none',
  '--preview-text-filter': 'none',
  '--preview-heading-filter': 'none',
  '--preview-body-color': 'var(--text-primary)',
  '--preview-heading-background': 'none',
  '--preview-heading-fill': 'currentColor'
}
const normalizePreviewTextShadowLevel = (level) => {
  const numericLevel = Number(level)
  return PREVIEW_TEXT_SHADOW_LEVELS.includes(numericLevel)
    ? numericLevel
    : DEFAULT_PREVIEW_TEXT_SHADOW_LEVEL
}
const previewTextShadowEnabled = ref(localStorage.getItem(PREVIEW_TEXT_SHADOW_ENABLED_KEY) === '1')
const previewTextShadowLevel = ref(normalizePreviewTextShadowLevel(localStorage.getItem(PREVIEW_TEXT_SHADOW_LEVEL_KEY)))
const DEFAULT_PREVIEW_PAGE_WIDTH = 80
const clampPreviewPageWidth = (value) => Math.max(40, Math.min(100, Number(value) || DEFAULT_PREVIEW_PAGE_WIDTH))
const previewPageWidth = ref(clampPreviewPageWidth(props.previewPageWidth))

const commitPreviewPageWidth = () => {
  emit('update:previewPageWidth', clampPreviewPageWidth(previewPageWidth.value))
}

watch(
  () => props.previewPageWidth,
  (value) => {
    previewPageWidth.value = clampPreviewPageWidth(value)
  }
)

const parserSource = computed(() => props.content || '')
const { getHeadings } = useOutlineParser(parserSource)
const outlineHeadings = computed(() => getHeadings())

const activeHeadingId = ref('')

const instance = getCurrentInstance()
const getPreviewEl = () => instance?.refs?.previewRef
const getSplitEditorEl = () => instance?.refs?.splitEditorRef

// 预览搜索和滚动状态
let previewHighlightTimer = null
let previewSearchActiveIndex = -1
let previewSearchActiveQuery = ''
let previewGSequenceTimer = null
let isPreviewGSequenceArmed = false
let previewScrollAnimationFrame = null
let previewScrollAnimationTarget = null
let previewScrollAnimationDuration = 180
let previewScrollAnimationLastTime = null
let previewHoldScrollFrame = null
let previewHoldScrollStartTimer = null
let previewHoldScrollDirection = 0
let previewHoldScrollKey = ''
let previewHoldScrollLastTime = null
const PREVIEW_HOLD_SCROLL_START_DELAY = 85
const PREVIEW_HOLD_SCROLL_LINES_PER_SECOND = 18
const renderer = new marked.Renderer()

function initMermaid() {
  mermaid.initialize({
    startOnLoad: false,
    theme: 'base',
    securityLevel: 'strict',
    flowchart: {
      useMaxWidth: false,
      htmlLabels: true,
      curve: 'basis',
      nodeSpacing: 100,
      rankSpacing: 60
    },
    themeVariables: diagramTheme(getComputedStyle(document.documentElement))
  })
}

renderer.code = function({ text, lang, escaped }) {
  const isMermaid = lang === 'mermaid'
  const codeHtml = hljs.getLanguage(lang)
    ? hljs.highlight(text, { language: lang }).value
    : hljs.highlightAuto(text).value

  const mermaidClass = isMermaid ? ' mermaid-source' : ''

  return `
    <div class="code-block-wrapper${mermaidClass}" data-lang="${lang || 'text'}" data-raw="${isMermaid ? encodeURIComponent(text) : ''}">
      <div class="code-block-header">
        <span>${lang || 'text'}</span>
        <button
          class="copy-btn"
          type="button"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
          </svg>
          <span>复制</span>
        </button>
      </div>
      <pre><code class="hljs language-${lang || 'text'}">${codeHtml}</code></pre>
    </div>
  `
}

marked.use({
  renderer,
  breaks: true,
  gfm: true
})

const previewContent = computed(() => {
  return cleanHtml(marked(props.content || ''), !!props.currentFile.isDisk)
})

const previewAreaStyle = computed(() => {
  if (props.isFullscreenPreview) {
    return { height: '100%', width: '100%' }
  }
  return {
    height: '100%',
    width: `${100 - props.splitPosition}%`,
    flex: '1 1 auto'
  }
})

function buildPreviewShadowStyle(level, isDarkMode) {
  if (!previewTextShadowEnabled.value) {
    return PREVIEW_SHADOW_NONE_STYLE
  }

  const intensity = normalizePreviewTextShadowLevel(level)
  const intensityIndex = intensity - 1

  if (isDarkMode) {
    const bodyAccent = [2, 3, 4, 5, 6, 8, 10][intensityIndex]
    const headingTopAccent = [6, 8, 10, 12, 14, 17, 20][intensityIndex]
    const headingBottomAccent = [9, 12, 15, 18, 21, 25, 29][intensityIndex]

    return {
      '--preview-text-shadow': 'none',
      '--preview-heading-shadow': 'none',
      '--preview-text-filter': 'none',
      '--preview-heading-filter': 'none',
      '--preview-body-color': `color-mix(in srgb, var(--text-primary) ${100 - bodyAccent}%, var(--accent-indigo) ${bodyAccent}%)`,
      '--preview-heading-background': `linear-gradient(180deg, color-mix(in srgb, var(--text-primary) ${100 - headingTopAccent}%, var(--accent-indigo) ${headingTopAccent}%) 0%, color-mix(in srgb, var(--text-primary) ${100 - headingBottomAccent}%, var(--accent-purple) ${headingBottomAccent}%) 100%)`,
      '--preview-heading-fill': 'transparent'
    }
  }

  const textAlpha = [0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4][intensityIndex]
  const ambientAlpha = [0.07, 0.1, 0.14, 0.18, 0.22, 0.26, 0.3][intensityIndex]
  const filterAlpha = [0.07, 0.1, 0.14, 0.18, 0.22, 0.26, 0.3][intensityIndex]
  const nearY = [1, 1, 2, 2, 3, 3, 4][intensity - 1]
  const nearBlur = [1, 2, 2, 3, 4, 5, 6][intensity - 1]
  const farY = [4, 6, 8, 10, 12, 14, 16][intensity - 1]
  const farBlur = [10, 14, 18, 22, 28, 34, 40][intensity - 1]
  const filterY = [2, 3, 5, 6, 8, 10, 12][intensity - 1]
  const filterBlur = [2, 2, 3, 4, 5, 6, 7][intensity - 1]
  const shadowColor = '38, 48, 73'
  const ambientColor = '38, 48, 73'
  const headingTextAlpha = Math.min(textAlpha + 0.08, 0.72)
  const headingAmbientAlpha = Math.min(ambientAlpha + 0.04, 0.32)
  const headingFilterAlpha = Math.min(filterAlpha + 0.06, 0.48)

  return {
    '--preview-text-shadow': `0 ${nearY}px ${nearBlur}px rgba(${shadowColor}, ${textAlpha}), 0 ${farY}px ${farBlur}px rgba(${ambientColor}, ${ambientAlpha})`,
    '--preview-heading-shadow': `0 ${nearY + 1}px ${nearBlur + 3}px rgba(${shadowColor}, ${headingTextAlpha}), 0 ${farY + 4}px ${farBlur + 8}px rgba(${ambientColor}, ${headingAmbientAlpha})`,
    '--preview-text-filter': `drop-shadow(0 ${filterY}px ${filterBlur}px rgba(${shadowColor}, ${filterAlpha}))`,
    '--preview-heading-filter': `drop-shadow(0 ${filterY + 3}px ${filterBlur + 2}px rgba(${shadowColor}, ${headingFilterAlpha}))`,
    '--preview-body-color': 'var(--text-primary)',
    '--preview-heading-background': 'linear-gradient(135deg, var(--text-primary) 0%, var(--accent-indigo) 100%)',
    '--preview-heading-fill': 'transparent'
  }
}

const previewTypographyStyle = computed(() => ({
  fontFamily: FONT_FAMILY_OPTIONS[previewFont.value] || FONT_FAMILY_OPTIONS.system,
  fontSize: `${previewFontSize.value}px`,
  lineHeight: String(previewLineHeight.value),
  ...buildPreviewShadowStyle(previewTextShadowLevel.value, props.isDark)
}))

const currentFileContent = computed(() => props.content ?? props.currentFile?.content ?? '')
const fileStats = computed(() => {
  const content = currentFileContent.value || ''
  const updatedAt = props.currentFile?.updatedAt || props.currentFile?.createdAt

  return {
    characters: content.length,
    lines: countContentLines(content),
    size: formatFileSize(getUtf8ByteSize(content)),
    updatedAt: formatFileDate(updatedAt)
  }
})

function countContentLines(content) {
  return content ? content.split(/\r\n|\r|\n/).length : 0
}

function getUtf8ByteSize(content) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(content).length
  }
  return content.length
}

function formatFileSize(bytes) {
  if (!bytes) return '0 B'
  const unit = 1024
  const units = ['B', 'KB', 'MB', 'GB']
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(unit)), units.length - 1)
  return `${parseFloat((bytes / Math.pow(unit, unitIndex)).toFixed(1))} ${units[unitIndex]}`
}

function formatFileDate(timestamp) {
  if (!timestamp) return '-'
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return '-'
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}`
}

function slugifyForDom(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\u4e00-\u9fa5]/g, (m) => m)
    .replace(/<[^>]+>/g, '')
    .replace(/[`*_~[\](){}#+.!]/g, '')
    .replace(/[^a-z0-9\u4e00-\u9fa5\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '') || 'heading'
}

function syncHeadingAnchors() {
  const container = previewRef.value
  if (!container) return

  const domHeadings = container.querySelectorAll('h1, h2, h3, h4, h5, h6')
  const parsed = outlineHeadings.value
  const used = new Set()

  domHeadings.forEach((node, index) => {
    const parsedItem = parsed[index]
    let id = parsedItem?.id || slugifyForDom(node.textContent || '')
    let uniqueId = id
    let cursor = 1
    while (used.has(uniqueId)) {
      uniqueId = `${id}-${cursor}`
      cursor += 1
    }
    used.add(uniqueId)
    node.setAttribute('id', uniqueId)
    node.dataset.outlineId = uniqueId
  })
}

function updateActiveHeadingFromScroll() {
  const container = previewRef.value
  if (!container) return
  const nodes = container.querySelectorAll('[data-outline-id]')
  if (!nodes.length) return

  const target = container.scrollTop + container.clientHeight * 0.25
  let current = ''
  nodes.forEach((node) => {
    if (node.offsetTop <= target) {
      current = node.dataset.outlineId || ''
    }
  })
  if (current) {
    activeHeadingId.value = current
  }
}

function setPreviewSettings(panelState) {
  showPreviewSettings.value = panelState
}

function setFontFamily(font) {
  previewFont.value = normalizePreviewFont(font)
}

function setFontSize(size) {
  previewFontSize.value = normalizePreviewFontSize(size)
}

function setLineHeight(height) {
  previewLineHeight.value = normalizePreviewLineHeight(height)
}

function setPreviewTextShadowLevel(level) {
  if (!previewTextShadowEnabled.value) return
  previewTextShadowLevel.value = normalizePreviewTextShadowLevel(level)
}

watch(previewTextShadowEnabled, (enabled) => {
  localStorage.setItem(PREVIEW_TEXT_SHADOW_ENABLED_KEY, enabled ? '1' : '0')
})

watch(previewFont, (font) => {
  localStorage.setItem(PREVIEW_FONT_KEY, normalizePreviewFont(font))
})

watch(previewFontSize, (size) => {
  localStorage.setItem(PREVIEW_FONT_SIZE_KEY, normalizePreviewFontSize(size))
})

watch(previewLineHeight, (height) => {
  localStorage.setItem(PREVIEW_LINE_HEIGHT_KEY, normalizePreviewLineHeight(height))
})

watch(previewTextShadowLevel, (level) => {
  localStorage.setItem(PREVIEW_TEXT_SHADOW_LEVEL_KEY, String(normalizePreviewTextShadowLevel(level)))
})

const exportStyleOptions = computed(() => {
  return {
    themeMode: 'current',
    previewFont: previewFont.value,
    previewFontSize: previewFontSize.value,
    previewLineHeight: previewLineHeight.value,
    previewPageWidth: previewPageWidth.value,
    includeTableOfContents: false,
    offline: false,
    includeExternalLinks: true,
    title: props.currentFile?.name || 'document.md'
  }
})

function buildExportOptions(overrides = {}) {
  return {
    ...exportStyleOptions.value,
    ...overrides
  }
}

function notify(message, type = 'info') {
  emit('notify', { message, type })
}

const handleInput = (e) => {
  emit('update:content', e.target.value)
  updateCursor(e)
}

const syncPreviewScroll = (e) => {
  if (isSyncing.value || props.isFullscreenPreview) return
  const editor = e.target
  const preview = getPreviewEl()
  if (!preview) return

  isSyncing.value = true
  const maxScrollTop = editor.scrollHeight - editor.clientHeight
  const scrollRatio = maxScrollTop > 0 ? editor.scrollTop / maxScrollTop : 0
  const previewMaxScrollTop = preview.scrollHeight - preview.clientHeight
  preview.scrollTop = scrollRatio * previewMaxScrollTop

  requestAnimationFrame(() => {
    updateActiveHeadingFromScroll()
    isSyncing.value = false
  })
}

const syncEditorScroll = (e) => {
  if (isSyncing.value || props.isFullscreenPreview) return
  const preview = e.target
  const editor = getSplitEditorEl()
  if (!editor) return

  isSyncing.value = true
  const maxScrollTop = preview.scrollHeight - preview.clientHeight
  const scrollRatio = maxScrollTop > 0 ? preview.scrollTop / maxScrollTop : 0
  const editorMaxScrollTop = editor.scrollHeight - editor.clientHeight
  editor.scrollTop = scrollRatio * editorMaxScrollTop

  requestAnimationFrame(() => {
    updateActiveHeadingFromScroll()
    isSyncing.value = false
  })
}

function handlePreviewScroll(e) {
  const preview = e.target
  if (props.isFullscreenPreview === false) {
    syncEditorScroll(e)
  }
  updateActiveHeadingFromScroll()
  if (preview) {
    const headings = preview.querySelectorAll('[data-outline-id]')
    const target = preview.scrollTop + preview.clientHeight * 0.25
    let found = ''
    headings.forEach((node) => {
      if (node.offsetTop <= target) {
        found = node.dataset.outlineId || ''
      }
    })
    if (found) {
      activeHeadingId.value = found
    }
  }
}

function handlePreviewWheel() {
  stopPreviewHoldScroll()
  cancelPreviewScrollAnimation()
}

const togglePreviewMode = () => {
  if (!props.isPreviewMode) {
    emit('togglePreviewMode')
    emit('toggleFullscreenPreview')
  } else {
    emit('exitPreviewMode')
  }
}
const toggleFullscreenPreview = () => emit('toggleFullscreenPreview')
const exitPreviewMode = () => emit('exitPreviewMode')
const toggleZenMode = () => emit('toggleZenMode')
const toggleOutline = () => {
  showOutline.value = !showOutline.value
}
const startResize = (e) => emit('startResize', e)

const toggleSplitMode = () => {
  if (!props.isPreviewMode) {
    emit('togglePreviewMode')
  } else {
    emit('toggleFullscreenPreview')
  }
}

let mermaidRenderCount = 0
let previewPostRenderFrame = null

function getNumberOrNaN(value) {
  const valueString = String(value || '').trim()
  const parsed = Number.parseFloat(valueString)
  return Number.isFinite(parsed) ? parsed : NaN
}

function getMermaidSvgSize(svg) {
  if (!svg) return null

  const viewBox = svg.getAttribute('viewBox')
  if (viewBox) {
    const parts = viewBox.split(/\s+/).map((item) => Number.parseFloat(item)).filter((item) => Number.isFinite(item))
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      return { width: parts[2], height: parts[3] }
    }
  }

  const width = getNumberOrNaN(svg.getAttribute('width'))
  const height = getNumberOrNaN(svg.getAttribute('height'))
  if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
    return { width, height }
  }

  const box = svg.getBoundingClientRect()
  if (box.width > 0 && box.height > 0) {
    return { width: box.width, height: box.height }
  }

  return null
}

function fitMermaidToContainer(wrapper) {
  if (!wrapper) return

  const chart = wrapper.querySelector('.mermaid-chart')
  const svg = chart?.querySelector('svg')
  if (!chart || !svg) return

  const size = getMermaidSvgSize(svg)
  if (!size) return

  const containerWidth = wrapper.clientWidth
  const containerHeight = wrapper.clientHeight
  if (!containerWidth || !containerHeight || size.width <= 0 || size.height <= 0) return

  const safeW = Math.max(1, size.width)
  const safeH = Math.max(1, size.height)
  const widthScale = containerWidth / safeW
  const heightScale = containerHeight / safeH
  const scale = Math.min(1, widthScale, heightScale)

  const targetWidth = Math.max(1, Math.round(size.width * scale))
  const targetHeight = Math.max(1, Math.round(size.height * scale))

  chart.style.width = `${targetWidth}px`
  chart.style.height = `${targetHeight}px`
  svg.style.width = `${targetWidth}px`
  svg.style.height = `${targetHeight}px`
  svg.style.maxWidth = '100%'
  svg.style.maxHeight = '100%'
}

function fitAllMermaidCharts() {
  const previewEl = previewRef.value
  if (!previewEl) return

  const wrappers = previewEl.querySelectorAll('.mermaid-wrapper')
  wrappers.forEach((wrapper) => fitMermaidToContainer(wrapper))
}

function removeDuplicateMermaidArtifacts() {
  const previewEl = previewRef.value
  if (!previewEl) return

  previewEl.querySelectorAll('.mermaid-source[data-processed]').forEach((block) => {
    const artifacts = []
    let sibling = block.previousElementSibling

    while (sibling?.classList?.contains('mermaid-wrapper') || sibling?.classList?.contains('mermaid-error')) {
      artifacts.push(sibling)
      sibling = sibling.previousElementSibling
    }

    artifacts.slice(1).forEach((artifact) => artifact.remove())
  })
}

async function renderMermaid() {
  const previewEl = previewRef.value
  if (!previewEl) return

  // 保留旧图直到新图渲染完成，切换主题时避免滚动位置跳动。
  const theme = props.theme
  const mermaidBlocks = previewEl.querySelectorAll(`.mermaid-source:not([data-render-theme="${theme}"])`)
  if (!mermaidBlocks.length) return
  initMermaid()
  for (const block of mermaidBlocks) {
    if (!previewEl.contains(block) || theme !== props.theme) return
    if (block.dataset.renderTheme === theme) continue
    block.dataset.renderTheme = theme
    const token = String(++mermaidRenderCount)
    block.setAttribute('data-processed', 'pending')
    block.setAttribute('data-render-token', token)

    try {
      const codeEl = block.querySelector('code')
      const text = codeEl ? codeEl.textContent : ''
      const id = 'mermaid-render-' + token
      const { svg } = await mermaid.render(id, text)
      if (!block.isConnected || !previewEl.contains(block) || block.getAttribute('data-render-token') !== token) continue

      const wrapper = document.createElement('div')
      wrapper.className = 'mermaid-wrapper'
      wrapper.setAttribute('data-render-token', token)
      wrapper.innerHTML = '<div class="mermaid-chart">' + svg + '</div>'
      wrapper.setAttribute('data-processed', 'true')

      const expandBtn = document.createElement('button')
      expandBtn.type = 'button'
      expandBtn.className = 'mermaid-expand-btn'
      expandBtn.title = '全屏查看'
      expandBtn.setAttribute('aria-label', '全屏查看图表')
      expandBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3"/></svg>'
      expandBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        openMermaidViewer(wrapper)
      })
      wrapper.appendChild(expandBtn)

      block.parentNode.insertBefore(wrapper, block)
      block.style.display = 'none'
      block.setAttribute('data-processed', 'true')

      requestAnimationFrame(() => {
        fitMermaidToContainer(wrapper)
      })
    } catch (e) {
      if (!block.isConnected || !previewEl.contains(block) || block.getAttribute('data-render-token') !== token) continue
      block.style.display = ''
      const errorDiv = document.createElement('div')
      errorDiv.className = 'mermaid-error'
      errorDiv.textContent = e.message || 'Mermaid 渲染错误'
      block.parentNode.insertBefore(errorDiv, block)
      block.setAttribute('data-processed', 'true')
    }
  }

  removeDuplicateMermaidArtifacts()
}

const mermaidResizeHandler = () => {
  requestAnimationFrame(() => {
    fitAllMermaidCharts()
  })
}

const mermaidViewerStageRef = ref(null)
const mermaidViewerHostRef = ref(null)
const mermaidViewer = reactive({
  open: false,
  scale: 1,
  x: 0,
  y: 0,
  panning: false
})

let mermaidViewerState = null
let mermaidViewerDrag = null
let mermaidViewerSuppressClick = false

const mermaidViewerHostStyle = computed(() => ({
  transform: `translate(${mermaidViewer.x}px, ${mermaidViewer.y}px)`
}))

// 缩放必须改 SVG 实际尺寸（靠 viewBox 矢量重绘），不能用 transform:scale——
// host 带 will-change:transform 会进合成层，位图纹理被拉伸导致放大模糊
function applyMermaidViewerSvgSize() {
  const state = mermaidViewerState
  if (!state?.svg) return
  state.svg.style.width = `${state.width * mermaidViewer.scale}px`
  state.svg.style.height = `${state.height * mermaidViewer.scale}px`
}

function openMermaidViewer(wrapper) {
  const chart = wrapper.querySelector('.mermaid-chart')
  const svg = chart?.querySelector('svg')
  if (!chart || !svg || mermaidViewer.open) return

  const size = getMermaidSvgSize(svg)
  const width = Math.max(1, Math.round(size?.width || 800))
  const height = Math.max(1, Math.round(size?.height || 600))

  mermaidViewerState = {
    wrapper,
    chart,
    svg,
    width,
    height,
    prevStyle: svg.getAttribute('style')
  }

  svg.style.width = `${width}px`
  svg.style.height = `${height}px`
  svg.style.maxWidth = 'none'
  svg.style.maxHeight = 'none'

  mermaidViewer.open = true
  mermaidViewer.scale = 1
  mermaidViewer.x = 0
  mermaidViewer.y = 0
  mermaidViewer.panning = false
  mermaidViewerDrag = null
  mermaidViewerSuppressClick = false

  nextTick(() => {
    const host = mermaidViewerHostRef.value
    if (!host || !mermaidViewerState) return
    host.appendChild(mermaidViewerState.svg)
    fitMermaidViewer()
  })

  window.addEventListener('keydown', handleMermaidViewerKeydown, true)
}

function closeMermaidViewer() {
  if (!mermaidViewer.open) return

  mermaidViewer.open = false
  window.removeEventListener('keydown', handleMermaidViewerKeydown, true)

  const state = mermaidViewerState
  mermaidViewerState = null
  mermaidViewerDrag = null
  if (!state) return

  if (state.svg.isConnected && state.chart.isConnected) {
    if (state.prevStyle == null) {
      state.svg.removeAttribute('style')
    } else {
      state.svg.setAttribute('style', state.prevStyle)
    }
    state.chart.appendChild(state.svg)
    requestAnimationFrame(() => {
      if (state.wrapper.isConnected) fitMermaidToContainer(state.wrapper)
    })
  }
}

function handleMermaidViewerKeydown(e) {
  if (!mermaidViewer.open || e.key !== 'Escape') return
  e.preventDefault()
  e.stopPropagation()
  closeMermaidViewer()
}

function fitMermaidViewer() {
  const stage = mermaidViewerStageRef.value
  const svg = mermaidViewerState?.svg
  if (!stage || !svg) return

  const size = getMermaidSvgSize(svg)
  if (!size) return

  const availW = stage.clientWidth
  const availH = stage.clientHeight
  if (!availW || !availH) return

  const scale = Math.min((availW * 0.92) / size.width, (availH * 0.86) / size.height)
  mermaidViewer.scale = Math.min(4, Math.max(0.02, scale))
  mermaidViewer.x = 0
  mermaidViewer.y = 0
  applyMermaidViewerSvgSize()
}

function zoomMermaidViewerAt(clientX, clientY, factor) {
  const stage = mermaidViewerStageRef.value
  if (!stage) return

  const rect = stage.getBoundingClientRect()
  const cx = clientX - rect.left - rect.width / 2
  const cy = clientY - rect.top - rect.height / 2

  const prev = mermaidViewer.scale
  const next = Math.min(8, Math.max(0.02, prev * factor))
  if (next === prev) return

  const ratio = next / prev
  mermaidViewer.x = cx - ratio * (cx - mermaidViewer.x)
  mermaidViewer.y = cy - ratio * (cy - mermaidViewer.y)
  mermaidViewer.scale = next
  applyMermaidViewerSvgSize()
}

function handleMermaidViewerWheel(e) {
  e.preventDefault()
  const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
  zoomMermaidViewerAt(e.clientX, e.clientY, Math.exp(-delta * 0.0015))
}

function zoomMermaidViewerStep(factor) {
  const stage = mermaidViewerStageRef.value
  if (!stage) return
  const rect = stage.getBoundingClientRect()
  zoomMermaidViewerAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor)
}

function handleMermaidViewerPointerDown(e) {
  if (mermaidViewerDrag) return
  if (e.pointerType === 'mouse' && e.button !== 0) return

  mermaidViewerDrag = {
    pointerId: e.pointerId,
    lastX: e.clientX,
    lastY: e.clientY,
    distance: 0
  }
  mermaidViewer.panning = true
  try {
    e.currentTarget.setPointerCapture(e.pointerId)
  } catch (err) {
    /* 指针已被释放时忽略 */
  }
}

function handleMermaidViewerPointerMove(e) {
  const drag = mermaidViewerDrag
  if (!drag || e.pointerId !== drag.pointerId) return

  const dx = e.clientX - drag.lastX
  const dy = e.clientY - drag.lastY
  if (!dx && !dy) return

  drag.lastX = e.clientX
  drag.lastY = e.clientY
  drag.distance += Math.abs(dx) + Math.abs(dy)
  mermaidViewer.x += dx
  mermaidViewer.y += dy
}

function handleMermaidViewerPointerUp(e) {
  const drag = mermaidViewerDrag
  if (!drag || e.pointerId !== drag.pointerId) return

  mermaidViewerSuppressClick = drag.distance > 4
  mermaidViewerDrag = null
  mermaidViewer.panning = false
}

function handleMermaidViewerClick(e) {
  if (mermaidViewerSuppressClick) {
    mermaidViewerSuppressClick = false
    return
  }
  if (e.target.closest('.mermaid-viewer-host, .mermaid-viewer-toolbar, .mermaid-viewer-close')) return
  closeMermaidViewer()
}

function handleMermaidViewerDblClick(e) {
  if (e.target.closest('.mermaid-viewer-toolbar, .mermaid-viewer-close')) return
  fitMermaidViewer()
}

function runPreviewPostRender() {
  if (!props.isPreviewMode || !previewRef.value) return false

  syncHeadingAnchors()
  loadImages()
  renderMermaid()
  removeDuplicateMermaidArtifacts()
  fitAllMermaidCharts()
  updateActiveHeadingFromScroll()
  return true
}

function schedulePreviewPostRender(retries = 4) {
  if (previewPostRenderFrame) {
    window.cancelAnimationFrame(previewPostRenderFrame)
    previewPostRenderFrame = null
  }

  nextTick(() => {
    const attempt = (remainingRetries) => {
      previewPostRenderFrame = window.requestAnimationFrame(() => {
        previewPostRenderFrame = null
        if (runPreviewPostRender()) return
        if (remainingRetries > 0) {
          attempt(remainingRetries - 1)
        }
      })
    }

    attempt(retries)
  })
}

function handleEditorViewAfterEnter() {
  schedulePreviewPostRender()
}

onMounted(() => {
  window.addEventListener('resize', mermaidResizeHandler)
})

onUnmounted(() => {
  if (previewPostRenderFrame) {
    window.cancelAnimationFrame(previewPostRenderFrame)
    previewPostRenderFrame = null
  }
  window.removeEventListener('resize', mermaidResizeHandler)
  window.removeEventListener('keydown', handleMermaidViewerKeydown, true)
  mermaidViewerState = null
  mermaidViewerDrag = null
})

watch(
  () => [props.currentFile.id, props.currentFile.entry, props.content, props.isPreviewMode, props.isFullscreenPreview, props.theme],
  () => {
    schedulePreviewPostRender()
  },
  { immediate: true }
)

const showFind = ref(false)
const findInput = ref(null)
const needle = ref('')
const cursor = ref('')
const count = computed(() => needle.value ? props.content.toLowerCase().split(needle.value.toLowerCase()).length - 1 : 0)

function find() {
  showFind.value = true
  nextTick(() => { findInput.value?.focus(); findInput.value?.select() })
}

function hideFind() {
  showFind.value = false
  clearPreviewSearchHighlight()
  getVisibleEditorEl()?.focus()
}

function updateCursor(e) {
  if (e.target.tagName !== 'TEXTAREA') return
  const before = e.target.value.slice(0, e.target.selectionStart)
  cursor.value = '行 ' + before.split('\n').length + '，列 ' + (before.length - before.lastIndexOf('\n'))
}

function findNext(direction) {
  if (!needle.value) return
  if (props.isPreviewMode) repeatPreviewSearch(direction, needle.value)
  if (props.isFullscreenPreview) return
  const el = getVisibleEditorEl()
  if (!el) return
  const content = el.value.toLowerCase()
  const term = needle.value.toLowerCase()
  let i = direction > 0 ? content.indexOf(term, el.selectionEnd)
    : el.selectionStart ? content.lastIndexOf(term, el.selectionStart - 1) : -1
  if (i < 0) i = direction > 0 ? content.indexOf(term) : content.lastIndexOf(term)
  if (i < 0) return
  el.setSelectionRange(i, i + term.length)
  el.scrollTop = (content.slice(0, i).split('\n').length - 1) * parseFloat(getComputedStyle(el).lineHeight) - el.clientHeight / 3
  updateCursor({ target: el })
}

function paste(event) {
  if (event.target.tagName !== 'TEXTAREA') return
  const image = Array.from(event.clipboardData?.files || []).find(f => f.type === 'image/png')
  if (image) {
    event.preventDefault()
    emit('pasteImage', { image, input: event.target })
  }
}

const imageUrls = new Set()
function releaseImages() {
  for (const url of imageUrls) URL.revokeObjectURL(url)
  imageUrls.clear()
}
function loadImages() {
  const entry = props.currentFile.entry
  if (!entry) return
  for (const img of previewRef.value.querySelectorAll('img[data-local]:not([src])')) {
    const src = img.dataset.local
    if (!imageFile.test(src.split(/[?#]/)[0])) continue
    fs.relative(entry, src).then(fs.read).then(bytes => {
      if (!img.isConnected || img.hasAttribute('src') || entry !== props.currentFile.entry) return
      const ext = src.split(/[?#]/)[0].split('.').pop().toLowerCase()
      const mime = { svg: 'svg+xml', jpg: 'jpeg' }[ext] || ext
      const url = URL.createObjectURL(new Blob([bytes], { type: 'image/' + mime }))
      imageUrls.add(url)
      img.src = url
    }).catch(() => { img.title = '无法访问图片，请打开所在文件夹或检查路径' })
  }
}
onUnmounted(releaseImages)
watch(() => [props.currentFile.id, props.content, props.isPreviewMode], releaseImages)
watch(() => props.currentFile.id, () => { cursor.value = ''; showFind.value = false })

async function previewClick(event) {
  const copy = event.target.closest('.copy-btn')
  if (copy) {
    const code = copy.closest('.code-block-wrapper')?.querySelector('code')
    if (!code) return
    try { await navigator.clipboard.writeText(code.innerText); notify('代码已复制', 'success') }
    catch { notify('剪贴板不可用', 'error') }
    return
  }
  const link = event.target.closest('a')
  if (!link) return
  event.preventDefault()
  const href = link.getAttribute('href') || ''
  if (href.startsWith('#')) {
    let anchor
    try { anchor = decodeURIComponent(href.slice(1)) } catch { return }
    const heading = Array.from(previewRef.value.querySelectorAll('h1,h2,h3,h4,h5,h6'))
      .find(node => node.id === href.slice(1) || node.textContent.trim() === anchor)
    heading?.scrollIntoView({ block: 'start' })
  } else if (/^https?:\/\//i.test(href)) {
    if (fs.desktop) {
      await navigator.clipboard.writeText(href)
      notify('外部链接已复制，可在浏览器中打开。')
    } else window.open(href, '_blank', 'noopener,noreferrer')
  } else if (href) emit('openLink', href)
}

function handleScrollToHeading({ heading }) {
  const preview = getPreviewEl()
  if (!preview) return

  const headings = preview.querySelectorAll('h1, h2, h3, h4, h5, h6')
  for (const h of headings) {
    if (h.dataset.outlineId === heading.id || h.textContent.trim() === heading.text) {
      isSyncing.value = true
      h.scrollIntoView({ behavior: 'smooth', block: 'start' })
      activeHeadingId.value = heading.id
      requestAnimationFrame(() => {
        isSyncing.value = false
      })
      break
    }
  }
}

function getVisibleEditorEl() {
  if (props.isPreviewMode && !props.isFullscreenPreview) {
    return splitEditorRef.value
  }

  return editorRef.value || splitEditorRef.value
}

function scrollToLine(lineIndex = 0) {
  nextTick(() => {
    const editor = getVisibleEditorEl()
    if (!editor) return

    const lines = String(props.content || '').split('\n')
    const lastLineIndex = Math.max(0, lines.length - 1)
    const targetLine = Math.max(0, Math.min(Number(lineIndex) || 0, lastLineIndex))
    const style = window.getComputedStyle(editor)
    const fontSize = parseFloat(style.fontSize) || 16
    const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.6
    const targetTop = Math.max(0, targetLine * lineHeight - editor.clientHeight * 0.35)
    const cursor = lines
      .slice(0, targetLine)
      .reduce((sum, line) => sum + line.length + 1, 0)

    editor.focus()
    editor.scrollTop = targetTop
    editor.setSelectionRange(cursor, cursor)
  })
}

function markdownTableLineToText(line) {
  const source = String(line || '').trim()
  if (!source.includes('|')) return source

  const cells = source
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
    .filter(Boolean)

  if (cells.length < 2) return source
  if (cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s+/g, '')))) {
    return ''
  }

  return cells.join(' ')
}

function stripMarkdownLine(line) {
  return markdownTableLineToText(line)
    .replace(/^#{1,6}\s+/, '')
    .replace(/^>\s*/, '')
    .replace(/^[-*+]\s+\[[ xX]\]\s+/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/^`{3,}\w*\s*/, '')
    .replace(/[*_`~[\]()#>]/g, '')
    .trim()
}

function normalizePreviewText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().toLowerCase()
}

function getPreviewNodeText(node) {
  if (!node) return ''
  if (node.matches?.('table, thead, tbody, tr')) {
    return Array.from(node.querySelectorAll('th, td'))
      .map((cell) => cell.textContent || '')
      .join(' ')
  }

  return node.textContent || ''
}

function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function getPreviewTargetScrollTop(preview, targetNode) {
  const previewRect = preview.getBoundingClientRect()
  const targetRect = targetNode.getBoundingClientRect()
  return preview.scrollTop + targetRect.top - previewRect.top - preview.clientHeight * 0.18
}

function getClampedPreviewScrollTop(preview, targetTop) {
  const maxScrollTop = Math.max(0, preview.scrollHeight - preview.clientHeight)
  return Math.max(0, Math.min(targetTop, maxScrollTop))
}

function cancelPreviewScrollAnimation() {
  if (previewScrollAnimationFrame) {
    window.cancelAnimationFrame(previewScrollAnimationFrame)
    previewScrollAnimationFrame = null
  }
  previewScrollAnimationTarget = null
  previewScrollAnimationDuration = 180
  previewScrollAnimationLastTime = null
}

function getPreviewScrollProgress(elapsed, duration) {
  return Math.min(1, 1 - Math.pow(0.02, elapsed / Math.max(50, duration)))
}

function animatePreviewScrollTop(preview, targetTop, duration = 180) {
  const nextTop = getClampedPreviewScrollTop(preview, targetTop)
  const distance = nextTop - preview.scrollTop

  previewScrollAnimationTarget = nextTop
  previewScrollAnimationDuration = Math.max(55, duration)

  if (Math.abs(distance) < 1 && !previewScrollAnimationFrame) {
    preview.scrollTop = nextTop
    cancelPreviewScrollAnimation()
    refreshPreviewScrollState()
    return
  }

  if (previewScrollAnimationFrame) return

  previewScrollAnimationLastTime = performance.now()

  function tick(now) {
    const elapsed = Math.max(0, now - (previewScrollAnimationLastTime || now))
    previewScrollAnimationLastTime = now

    const target = getClampedPreviewScrollTop(preview, previewScrollAnimationTarget)
    previewScrollAnimationTarget = target
    const remaining = target - preview.scrollTop

    if (Math.abs(remaining) < 0.5) {
      preview.scrollTop = target
      cancelPreviewScrollAnimation()
      refreshPreviewScrollState()
      return
    }

    const progress = getPreviewScrollProgress(elapsed, previewScrollAnimationDuration)
    preview.scrollTop += remaining * progress

    previewScrollAnimationFrame = window.requestAnimationFrame(tick)
  }

  previewScrollAnimationFrame = window.requestAnimationFrame(tick)
}

function setPreviewScrollTop(preview, targetTop, behavior = 'smooth', options = {}) {
  const nextTop = getClampedPreviewScrollTop(preview, targetTop)

  if (behavior === 'auto') {
    cancelPreviewScrollAnimation()
    preview.scrollTop = nextTop
    refreshPreviewScrollState()
    return
  }

  animatePreviewScrollTop(preview, nextTop, options.duration)
}

function refreshPreviewScrollState() {
  requestAnimationFrame(() => {
    updateActiveHeadingFromScroll()
  })
}

function getPreviewLineStep(preview) {
  const style = window.getComputedStyle(preview)
  const fontSize = parseFloat(style.fontSize) || 16
  const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.6
  return Math.max(18, lineHeight)
}

function getPreviewScrollBase(preview) {
  return Number.isFinite(previewScrollAnimationTarget)
    ? previewScrollAnimationTarget
    : preview.scrollTop
}

function scrollPreviewBy(delta, duration = 120) {
  const preview = getPreviewEl()
  if (!preview) return false

  setPreviewScrollTop(preview, getPreviewScrollBase(preview) + delta, 'smooth', { duration })
  return true
}

function stopPreviewHoldScroll() {
  if (previewHoldScrollStartTimer) {
    window.clearTimeout(previewHoldScrollStartTimer)
    previewHoldScrollStartTimer = null
  }

  if (previewHoldScrollFrame) {
    window.cancelAnimationFrame(previewHoldScrollFrame)
    previewHoldScrollFrame = null
  }

  previewHoldScrollDirection = 0
  previewHoldScrollKey = ''
  previewHoldScrollLastTime = null
  refreshPreviewScrollState()
}

function tickPreviewHoldScroll(now) {
  const preview = getPreviewEl()
  if (!preview || !props.isPreviewMode || !previewHoldScrollDirection) {
    stopPreviewHoldScroll()
    return
  }

  const elapsed = Math.min(34, Math.max(0, now - (previewHoldScrollLastTime || now)))
  previewHoldScrollLastTime = now

  const lineStep = getPreviewLineStep(preview)
  const delta = previewHoldScrollDirection * lineStep * PREVIEW_HOLD_SCROLL_LINES_PER_SECOND * (elapsed / 1000)
  const nextTop = getClampedPreviewScrollTop(preview, preview.scrollTop + delta)

  if (Math.abs(nextTop - preview.scrollTop) < 0.2) {
    preview.scrollTop = nextTop
    stopPreviewHoldScroll()
    return
  }

  preview.scrollTop = nextTop
  previewHoldScrollFrame = window.requestAnimationFrame(tickPreviewHoldScroll)
}

function startPreviewHoldScroll(key, direction) {
  if (previewHoldScrollKey === key && previewHoldScrollDirection === direction) return

  stopPreviewHoldScroll()
  previewHoldScrollKey = key
  previewHoldScrollDirection = direction
  previewHoldScrollStartTimer = window.setTimeout(() => {
    previewHoldScrollStartTimer = null
    if (!previewHoldScrollDirection || !getPreviewEl() || !props.isPreviewMode) {
      stopPreviewHoldScroll()
      return
    }

    cancelPreviewScrollAnimation()
    previewHoldScrollLastTime = performance.now()
    previewHoldScrollFrame = window.requestAnimationFrame(tickPreviewHoldScroll)
  }, PREVIEW_HOLD_SCROLL_START_DELAY)
}

function handlePreviewLineScrollKey(key, direction, event = {}) {
  if (event.repeat && previewHoldScrollKey === key) {
    return true
  }

  const preview = getPreviewEl()
  if (!preview) return false

  scrollPreviewBy(direction * getPreviewLineStep(preview), PREVIEW_HOLD_SCROLL_START_DELAY)
  startPreviewHoldScroll(key, direction)
  return true
}

function scrollPreviewToEdge(edge, duration = 260) {
  const preview = getPreviewEl()
  if (!preview) return false

  const targetTop = edge === 'bottom'
    ? preview.scrollHeight - preview.clientHeight
    : 0
  setPreviewScrollTop(preview, targetTop, 'smooth', { duration })
  return true
}

function getPreviewHeadingNodes(preview) {
  const anchoredHeadings = Array.from(preview.querySelectorAll('[data-outline-id]'))
  if (anchoredHeadings.length > 0) return anchoredHeadings

  return Array.from(preview.querySelectorAll('h1, h2, h3, h4, h5, h6'))
}

function scrollPreviewToSiblingHeading(direction = 1) {
  const preview = getPreviewEl()
  if (!preview) return false

  const headings = getPreviewHeadingNodes(preview)
  if (headings.length === 0) return false

  const anchorTop = preview.scrollTop + preview.clientHeight * 0.18
  const target = direction > 0
    ? headings.find((node) => node.offsetTop > anchorTop + 4)
    : [...headings].reverse().find((node) => node.offsetTop < anchorTop - 4)

  if (!target) {
    return scrollPreviewToEdge(direction > 0 ? 'bottom' : 'top', 240)
  }

  setPreviewScrollTop(preview, getPreviewTargetScrollTop(preview, target), 'smooth', { duration: 220 })
  activeHeadingId.value = target.dataset.outlineId || activeHeadingId.value
  return true
}

function resetPreviewGSequence() {
  if (previewGSequenceTimer) {
    window.clearTimeout(previewGSequenceTimer)
    previewGSequenceTimer = null
  }
  isPreviewGSequenceArmed = false
}

function isSpaceKey(key, code) {
  return key === ' ' || key === 'Spacebar' || code === 'Space'
}

function handlePreviewVimKey(event = {}) {
  const preview = getPreviewEl()
  if (!props.isPreviewMode || !preview) return false

  const rawKey = String(event.key || '')
  const key = rawKey.toLowerCase()
  const isShift = !!event.shiftKey
  const isUpperG = rawKey === 'G' || (key === 'g' && isShift)
  const isLowerG = key === 'g' && !isUpperG

  if (!isLowerG) {
    resetPreviewGSequence()
  }

  if (isSpaceKey(rawKey, event.code)) {
    stopPreviewHoldScroll()
    cancelPreviewScrollAnimation()
    return scrollPreviewBy((isShift ? -1 : 1) * preview.clientHeight * 0.88, 190)
  }

  if (key === 'j' && !isShift) {
    return handlePreviewLineScrollKey('j', 1, event)
  }

  if (key === 'k' && !isShift) {
    return handlePreviewLineScrollKey('k', -1, event)
  }

  if (key === 'd' && !isShift) {
    return scrollPreviewBy(preview.clientHeight * 0.5, 170)
  }

  if (key === 'u' && !isShift) {
    return scrollPreviewBy(-preview.clientHeight * 0.5, 170)
  }

  if (isUpperG) {
    return scrollPreviewToEdge('bottom', 280)
  }

  if (key === 'g') {
    if (isPreviewGSequenceArmed) {
      resetPreviewGSequence()
      return scrollPreviewToEdge('top', 280)
    }

    isPreviewGSequenceArmed = true
    previewGSequenceTimer = window.setTimeout(resetPreviewGSequence, 600)
    return true
  }

  if (rawKey === '}') {
    return scrollPreviewToSiblingHeading(1)
  }

  if (rawKey === '{') {
    return scrollPreviewToSiblingHeading(-1)
  }

  return false
}

function handlePreviewVimKeyUp(event = {}) {
  const key = String(event.key || '').toLowerCase()
  if (key !== previewHoldScrollKey) return false

  stopPreviewHoldScroll()
  return true
}

function clearPreviewSearchHighlight(preview = getPreviewEl()) {
  if (previewHighlightTimer) {
    clearTimeout(previewHighlightTimer)
    previewHighlightTimer = null
  }
  if (!preview) return

  preview.querySelectorAll('mark.preview-search-mark').forEach((mark) => {
    const textNode = document.createTextNode(mark.textContent || '')
    mark.replaceWith(textNode)
    textNode.parentNode?.normalize?.()
  })
  preview.querySelectorAll('.preview-search-target').forEach((node) => {
    node.classList.remove('preview-search-target')
  })
  previewSearchActiveIndex = -1
  previewSearchActiveQuery = ''
}

function markPreviewText(root, query) {
  const needle = String(query || '').trim()
  if (!needle) return false

  const regex = new RegExp(escapeRegExp(needle), 'gi')
  const nodes = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement
      if (!parent || parent.closest('mark, script, style, .copy-btn')) {
        return NodeFilter.FILTER_REJECT
      }
      regex.lastIndex = 0
      return regex.test(node.nodeValue || '')
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_REJECT
    }
  })

  let node = walker.nextNode()
  while (node) {
    nodes.push(node)
    node = walker.nextNode()
  }

  nodes.forEach((textNode) => {
    const text = textNode.nodeValue || ''
    const fragment = document.createDocumentFragment()
    let cursor = 0
    regex.lastIndex = 0

    text.replace(regex, (match, offset) => {
      if (offset > cursor) {
        fragment.appendChild(document.createTextNode(text.slice(cursor, offset)))
      }
      const mark = document.createElement('mark')
      mark.className = 'preview-search-mark'
      mark.textContent = match
      fragment.appendChild(mark)
      cursor = offset + match.length
      return match
    })

    if (cursor < text.length) {
      fragment.appendChild(document.createTextNode(text.slice(cursor)))
    }
    textNode.replaceWith(fragment)
  })

  return nodes.length > 0
}

function getPreviewSearchMarks(preview) {
  return Array.from(preview.querySelectorAll('mark.preview-search-mark'))
}

function getPreviewSearchTargetNode(mark) {
  return mark?.closest?.('td, th, tr, h1, h2, h3, h4, h5, h6, p, li, blockquote, pre, table') || mark
}

function setActivePreviewSearchMark(preview, index) {
  const marks = getPreviewSearchMarks(preview)
  if (marks.length === 0) return false

  const activeIndex = (index + marks.length) % marks.length
  marks.forEach((mark) => mark.classList.remove('preview-search-current'))
  preview.querySelectorAll('.preview-search-target').forEach((node) => {
    node.classList.remove('preview-search-target')
  })

  const activeMark = marks[activeIndex]
  const targetNode = getPreviewSearchTargetNode(activeMark)
  activeMark.classList.add('preview-search-current')
  targetNode?.classList?.add('preview-search-target')
  setPreviewScrollTop(preview, getPreviewTargetScrollTop(preview, targetNode || activeMark))
  previewSearchActiveIndex = activeIndex
  return true
}

function armPreviewHighlightCleanup(preview) {
  if (previewHighlightTimer) {
    clearTimeout(previewHighlightTimer)
  }
  previewHighlightTimer = setTimeout(() => {
    clearPreviewSearchHighlight(preview)
  }, 6000)
}

function highlightPreviewSearchTarget(preview, targetNode, searchQuery, targetText) {
  clearPreviewSearchHighlight(preview)
  if (!targetNode) return

  const cleanedQuery = stripMarkdownLine(searchQuery)
  const needle = cleanedQuery || searchQuery
  const highlighted = markPreviewText(preview, needle)
  if (!highlighted && targetText) {
    markPreviewText(targetNode, targetText)
  }

  const marks = getPreviewSearchMarks(preview)
  const activeIndex = Math.max(0, marks.findIndex((mark) => targetNode.contains(mark)))
  if (!setActivePreviewSearchMark(preview, activeIndex)) {
    targetNode.classList.add('preview-search-target')
  }
  previewSearchActiveQuery = normalizePreviewText(needle || targetText)
  armPreviewHighlightCleanup(preview)
}

function repeatPreviewSearch(direction = 1, searchQuery = '') {
  const preview = getPreviewEl()
  const needle = stripMarkdownLine(searchQuery) || searchQuery
  const normalizedNeedle = normalizePreviewText(needle)
  if (!preview || !normalizedNeedle) return false

  const directionStep = direction >= 0 ? 1 : -1
  const previousActiveIndex = previewSearchActiveIndex
  const queryChanged = normalizePreviewText(previewSearchActiveQuery) !== normalizedNeedle
  clearPreviewSearchHighlight(preview)
  if (!markPreviewText(preview, needle)) return false

  const marks = getPreviewSearchMarks(preview)
  const baseIndex = queryChanged
    ? (directionStep > 0 ? -1 : 0)
    : previousActiveIndex
  const nextIndex = baseIndex + directionStep

  previewSearchActiveQuery = normalizedNeedle
  const handled = setActivePreviewSearchMark(preview, nextIndex)
  if (handled) {
    armPreviewHighlightCleanup(preview)
  }
  return handled
}

function scrollPreviewToLine(lineIndex = 0, searchQuery = '') {
  nextTick(() => {
    requestAnimationFrame(() => {
      const preview = getPreviewEl()
      if (!preview) return

      const lines = String(props.content || '').split('\n')
      const lastLineIndex = Math.max(0, lines.length - 1)
      const targetLine = Math.max(0, Math.min(Number(lineIndex) || 0, lastLineIndex))
      const targetText = normalizePreviewText(stripMarkdownLine(lines[targetLine]))
      const previousSameLineCount = targetText
        ? lines
          .slice(0, targetLine)
          .filter((line) => normalizePreviewText(stripMarkdownLine(line)) === targetText)
          .length
        : 0

      const blocks = Array.from(preview.querySelectorAll(
        'h1, h2, h3, h4, h5, h6, p, li, blockquote, pre, tr, th, td, table, hr'
      ))
      const matches = targetText
        ? blocks.filter((node) => normalizePreviewText(getPreviewNodeText(node)).includes(targetText))
        : []
      const targetNode = matches[Math.min(previousSameLineCount, Math.max(0, matches.length - 1))]

      isSyncing.value = true
      if (targetNode) {
        setPreviewScrollTop(preview, getPreviewTargetScrollTop(preview, targetNode))
        highlightPreviewSearchTarget(preview, targetNode, searchQuery, targetText)
      } else {
        const ratio = lastLineIndex > 0 ? targetLine / lastLineIndex : 0
        setPreviewScrollTop(preview, ratio * Math.max(0, preview.scrollHeight - preview.clientHeight))
        clearPreviewSearchHighlight(preview)
      }

      requestAnimationFrame(() => {
        updateActiveHeadingFromScroll()
        isSyncing.value = false
      })
    })
  })
}

function handleExport(format) {
  showExportMenu.value = false
  const fileName = props.currentFile?.name || 'document.md'
  const htmlTitle = fileName

  switch (format) {
    case 'md':
      exportAsMarkdown(props.content, fileName)
      break
    case 'html':
      exportAsHTML(props.content, fileName, buildExportOptions({ title: htmlTitle }))
      break
    case 'txt':
      exportAsPlainText(props.content, fileName)
      break
    case 'richtext':
      copyAsRichText(props.content).then(() => {
        notify('已复制富文本到剪贴板', 'success')
      }).catch(() => {
        notify('复制富文本失败，请检查剪贴板权限。', 'error')
      })
      break
    case 'workspace':
      emit('exportWorkspace')
      break
  }
}

watch(() => props.isPreviewMode, (isPreviewMode) => {
  if (!isPreviewMode) {
    resetPreviewGSequence()
    stopPreviewHoldScroll()
    cancelPreviewScrollAnimation()
  }
})

function dismissPopovers(e) {
  if (!e.target.closest('.export-wrapper')) showExportMenu.value = false
  if (!e.target.closest('.preview-settings, .preview-settings-btn')) showPreviewSettings.value = false
}

onMounted(() => {
  window.addEventListener('blur', stopPreviewHoldScroll)

  document.addEventListener('click', dismissPopovers)
  schedulePreviewPostRender()
})

onUnmounted(() => {
  resetPreviewGSequence()
  stopPreviewHoldScroll()
  cancelPreviewScrollAnimation()
  window.removeEventListener('blur', stopPreviewHoldScroll)
  document.removeEventListener('click', dismissPopovers)
})

defineExpose({ editorRef, splitEditorRef, toggleOutline, scrollToLine, scrollPreviewToLine, repeatPreviewSearch, handlePreviewVimKey, handlePreviewVimKeyUp })
</script>

<style scoped>
.editor-container {
  display: flex;
  flex-direction: column;
  width: 100%;
  flex: 1;
  min-height: 0;
  background: var(--editor-bg);
  position: relative;
  overflow: hidden;
}

.zen-exit-floating-btn {
  position: absolute;
  top: 1rem;
  right: 1rem;
  z-index: 80;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  height: 2.5rem;
  padding: 0 0.85rem;
  border: 1px solid var(--border-color-strong);
  border-radius: 999px;
  background: var(--glass-bg);
  color: var(--text-primary);
  box-shadow: var(--surface-shadow);
  backdrop-filter: var(--glass-backdrop, blur(16px) saturate(1.2));
  -webkit-backdrop-filter: var(--glass-backdrop, blur(16px) saturate(1.2));
  cursor: pointer;
  font-size: 0.82rem;
  font-weight: 600;
  line-height: 1;
  transition: transform 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease, border-color 0.2s ease;
}

.zen-exit-floating-btn svg {
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
}

.zen-exit-floating-btn:hover {
  border-color: var(--accent-indigo);
  background: var(--menu-bg);
  box-shadow: 0 0 0 1px var(--accent-glow), var(--surface-shadow-hover);
  transform: translateY(-1px);
}

.zen-exit-floating-btn:active {
  transform: translateY(0);
}

.zen-exit-floating-btn:focus-visible {
  outline: 2px solid var(--accent-indigo);
  outline-offset: 3px;
}

.fade-scale-enter-active,
.fade-scale-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.fade-scale-enter-from,
.fade-scale-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.96);
}

@media (max-width: 640px) {
  .zen-exit-floating-btn {
    top: 0.75rem;
    right: 0.75rem;
    width: 2.5rem;
    padding: 0;
    gap: 0;
  }

  .zen-exit-floating-btn span {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
}


.editor-main {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.editor-area {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

/* 顶部工具栏 - 毛玻璃效果 */
.top-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.5rem 1rem;
  border-bottom: 1px solid var(--top-bar-border);
  background: var(--top-bar-bg);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  flex-shrink: 0;
  position: relative;
  z-index: 10;
}

.top-bar-left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  flex: 1 1 auto;
}

.filename {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  letter-spacing: -0.01em;
  flex: 0 1 auto;
}

.file-meta {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  min-width: 0;
  overflow: hidden;
}

.file-info {
  font-size: 0.75rem;
  color: var(--text-muted);
  padding: 0.15rem 0.5rem;
  background: var(--hover-bg);
  border-radius: 9999px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  flex: 0 0 auto;
}

.file-info-date {
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 13rem;
}

.top-bar-right {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  flex: 0 0 auto;
}

/* 图标按钮 - 悬停动画 */
.icon-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 0.625rem;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;
  overflow: hidden;
}

.icon-btn:hover {
  background: var(--icon-btn-hover);
  color: var(--brand);
}

.icon-btn.active {
  background: var(--icon-btn-active);
  color: var(--brand);
  border-color: var(--accent-glow);
}

.icon-btn svg {
  width: 1.1rem;
  height: 1.1rem;
  position: relative;
  z-index: 1;
}

.preview-settings-btn {
  position: relative;
}

.zen-btn-icon {
  font-family: 'SF Mono', 'Fira Code', Consolas, monospace;
  font-weight: 700;
  font-size: 0.9rem;
  line-height: 1;
  position: relative;
  z-index: 1;
}

/* 预览按钮 - 渐变背景 */
.preview-btn {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.45rem 0.875rem;
  border: 1px solid transparent;
  border-radius: 0.625rem;
  background: var(--icon-btn-bg);
  color: var(--text-primary);
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  position: relative;
  overflow: hidden;
}

.preview-btn:hover {
  background: var(--icon-btn-hover);
  border-color: var(--border-color);
  transform: translateY(-1px);
  box-shadow: var(--surface-shadow-hover);
}

.preview-btn:active {
  transform: translateY(0);
}

.preview-btn svg {
  width: 1.1rem;
  height: 1.1rem;
  position: relative;
  z-index: 1;
}

.preview-btn span {
  position: relative;
  z-index: 1;
}

/* 导出菜单 */
.export-wrapper {
  position: relative;
}

.export-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  min-width: 200px;
  padding: 0.5rem;
  background: var(--menu-bg);
  border: 1px solid var(--menu-border);
  border-radius: 0.75rem;
  box-shadow: var(--overlay-shadow);
  z-index: 50;
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}

.export-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 0.875rem;
  border-radius: 0.5rem;
  cursor: pointer;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
  transition: all 0.15s ease;
}

.export-item:hover {
  background: var(--menu-hover);
  transform: translateX(2px);
}

.export-item svg {
  width: 1.1rem;
  height: 1.1rem;
  color: var(--text-muted);
  transition: color 0.15s ease;
}

.export-item:hover svg {
  color: var(--accent-indigo);
}

.export-divider {
  height: 1px;
  margin: 0.375rem 0.5rem;
  background: var(--menu-border);
}

/* 菜单动画 */
.menu-enter-active,
.menu-leave-active {
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  transform-origin: top right;
}

.menu-enter-from,
.menu-leave-to {
  opacity: 0;
  transform: scale(0.95) translateY(-4px);
}

/* 编辑区域 */
.editor-content {
  flex: 1;
  display: flex;
  min-height: 0;
  position: relative;
  overflow: hidden;
}

.editor-wrapper {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  position: relative;
}

.editor-textarea {
  width: 100%;
  height: 100%;
  padding: 1.5rem;
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  font-family: 'SF Mono', 'Fira Code', 'Consolas', monospace;
  font-size: 0.9375rem;
  line-height: 1.7;
  color: var(--text-primary);
  tab-size: 2;
}

.editor-textarea.split {
  padding: 1rem;
  font-size: 0.875rem;
}

/* 交叉淡入淡出 */
.crossfade-enter-active,
.crossfade-leave-active {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.crossfade-enter-from {
  opacity: 0;
  transform: translateX(8px);
}

.crossfade-leave-to {
  opacity: 0;
  transform: translateX(-8px);
}

.preview-container {
  display: flex;
  width: 100%;
  height: 100%;
}

.split-editor-wrapper {
  flex-shrink: 0;
  overflow: hidden;
  position: relative;
}

/* 分割线 - 拖拽效果 */
.resize-handle {
  width: 5px;
  cursor: col-resize;
  flex-shrink: 0;
  position: relative;
  background: linear-gradient(to right, transparent 2px, var(--divider) 2px 3px, transparent 3px);
  transition: background 0.2s ease, box-shadow 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.resize-handle:hover,
.resize-handle.resizing {
  background: var(--accent-indigo);
  box-shadow: none;
}

.resize-indicator {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 3px;
  height: 32px;
  border-radius: 2px;
  background: currentColor;
  opacity: 0.2;
  transition: all 0.2s ease;
}

.resize-handle:hover .resize-indicator,
.resize-handle.resizing .resize-indicator {
  opacity: 0.6;
  height: 48px;
}

.resize-glow {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 20px;
  height: 60px;
  background: radial-gradient(ellipse, var(--accent-glow) 0%, transparent 70%);
  opacity: 0;
  transition: opacity 0.2s ease;
  pointer-events: none;
}

.resize-handle:hover .resize-glow,
.resize-handle.resizing .resize-glow {
  opacity: 1;
}

.preview-wrapper {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--preview-bg);
}

.preview-wrapper.fullscreen {
  width: 100% !important;
  flex: none !important;
}

.preview-toolbar {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 0.25rem;
  opacity: 0;
  transition: opacity 0.2s ease;
  pointer-events: none;
}

.preview-wrapper:hover .preview-toolbar {
  opacity: 1;
  pointer-events: auto;
}

.toolbar-icon-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border-radius: 0.5rem;
  border: 1px solid var(--menu-border);
  background: var(--menu-bg);
  backdrop-filter: blur(8px);
  color: var(--text-muted);
  cursor: pointer;
  transition: all 0.15s ease;
}

.toolbar-icon-btn:hover {
  background: var(--menu-hover);
  color: var(--text-primary);
  border-color: var(--accent-indigo);
  box-shadow: var(--surface-shadow-hover);
}

.toolbar-icon-btn svg {
  width: 1rem;
  height: 1rem;
}

.preview-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 1.75rem max(24px, (100% - var(--reading-width, 80%)) / 2) 6rem;
}

.preview-content:focus {
  outline: none;
}

.preview-content:focus-visible {
  outline: none;
}

:deep(.preview-search-target) {
  border-radius: 0.55rem;
  outline: 2px solid var(--warning-border);
  outline-offset: 0.25rem;
  background: var(--warning-bg);
  transition: background 0.2s ease, outline-color 0.2s ease;
}

:deep(tr.preview-search-target > th),
:deep(tr.preview-search-target > td),
:deep(th.preview-search-target),
:deep(td.preview-search-target) {
  background: var(--warning-bg);
  box-shadow: inset 0 0 0 1px var(--warning-border);
}

:deep(mark.preview-search-mark) {
  padding: 0.05rem 0.16rem;
  border-radius: 0.22rem;
  background: var(--match);
  color: var(--text-primary);
  box-shadow: 0 0 0 1px var(--warning-border);
}

:deep(mark.preview-search-mark.preview-search-current) {
  background: var(--match-current);
  box-shadow: 0 0 0 2px var(--warning);
}

.preview-settings {
  position: absolute;
  top: calc(100% + 6px);
  right: 14px;
  width: 296px;
  max-height: calc(100dvh - 115px);
  overflow-y: auto;
  padding: 16px;
  border-radius: 14px;
  background: var(--menu-bg);
  border: 1px solid var(--menu-border);
  box-shadow: var(--overlay-shadow);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.preview-settings .setting-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}

.preview-settings .setting-group label {
  width: 100%;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.preview-settings .setting-group button {
  flex: 1;
  min-height: 30px;
  border: 1px solid var(--menu-border);
  border-radius: 0.45rem;
  background: transparent;
  color: var(--text-primary);
  font-size: 0.75rem;
  padding: 0.2rem 0.5rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.preview-settings .setting-group button:hover {
  background: var(--menu-hover);
}

.preview-settings .setting-group button.active {
  background: var(--icon-btn-active);
  color: var(--accent-indigo);
  border-color: var(--accent-indigo);
}

.preview-settings .setting-group button:disabled {
  cursor: not-allowed;
  opacity: 0.42;
  transform: none;
}

.preview-settings .setting-group button:disabled:hover {
  background: transparent;
}

.preview-settings .shadow-strength-group.disabled label {
  opacity: 0.62;
}

.preview-settings .setting-slider {
  width: 100%;
  margin-top: 0.25rem;
  accent-color: var(--accent-indigo);
}

.preview-settings .setting-group.setting-group-toggle label {
  width: auto;
}

.preview-settings .setting-group.setting-group-toggle {
  padding-top: 12px;
  border-top: 1px solid var(--border-color);
  align-items: center;
  justify-content: space-between;
}

.preview-settings .toggle-switch {
  display: inline-flex;
  align-items: center;
  cursor: pointer;
}

.preview-settings .toggle-switch input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.preview-settings .toggle-switch input:focus-visible + .toggle-track {
  outline: 2px solid var(--brand);
  outline-offset: 3px;
}

.preview-settings .toggle-track {
  width: 32px;
  height: 18px;
  border-radius: 999px;
  background: var(--switch-track);
  position: relative;
  transition: background-color 0.2s ease;
}

.preview-settings .toggle-thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--on-brand);
  transition: transform 0.2s ease;
}

.preview-settings .toggle-switch input:checked + .toggle-track {
  background: var(--accent-indigo);
}

.preview-settings .toggle-switch input:checked + .toggle-track .toggle-thumb {
  transform: translateX(14px);
}

.editor-container.zen-mode .preview-content {
  max-width: 100%;
  width: 100%;
  margin: 0 auto;
  /* 以正文字号控制宽屏下的行长，保留更窄的用户设置。 */
  padding: 2em max(24px, (100% - min(46em, var(--reading-width, 80%))) / 2) 6em;
}

/* 代码块头部显示与交互 */
:deep(.code-block-header) {
  opacity: 1;
}

:deep(.copy-btn) {
  cursor: pointer;
  padding: 0.35rem 0.65rem;
  font-size: 0.75rem;
  font-weight: 500;
  border-radius: 6px;
  display: flex;
  align-items: center;
  gap: 0.35rem;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

:deep(.copy-btn:hover) {
  box-shadow: 0 4px 12px var(--accent-glow);
  transform: translateY(-1px);
}

:deep(.copy-btn:active) {
  transform: translateY(0);
}

:deep(.copy-btn.copied) {
  color: var(--success) !important;
}

:deep(.hljs) {
  border-radius: 0;
  background: transparent !important;
}

:deep(.mermaid-wrapper) {
  position: relative;
  margin: 1.5em 0;
  padding: 1.5em;
  background: var(--preview-bg);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  overflow: hidden;
  max-height: 80vh;
  min-height: 120px;
  display: flex;
  justify-content: center;
  align-items: center;
  box-shadow: var(--surface-shadow), inset 0 1px 0 rgba(255, 255, 255, 0.03);
}

:deep(.mermaid-expand-btn) {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 2;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--menu-bg);
  color: var(--text-muted);
  cursor: pointer;
  opacity: 0.65;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

:deep(.mermaid-expand-btn:hover),
:deep(.mermaid-expand-btn:focus-visible) {
  opacity: 1;
  color: var(--accent-indigo);
  border-color: var(--accent-indigo);
  box-shadow: 0 4px 12px var(--accent-glow);
  transform: translateY(-1px);
}

:deep(.mermaid-chart) {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 80px;
  width: 100%;
  max-height: calc(80vh - 3rem);
}

:deep(.mermaid-chart svg) {
  max-width: 100% !important;
  max-height: 100% !important;
  width: auto !important;
  height: auto !important;
  object-fit: contain;
  transform-origin: center center;
}

:deep(.mermaid-error) {
  color: var(--danger);
  font-size: 0.875rem;
  padding: 1em;
  background: var(--danger-bg);
  border-radius: 8px;
  font-family: 'SF Mono', 'Fira Code', 'Consolas', monospace;
  border: 1px solid var(--danger-border);
}

.mermaid-viewer {
  position: fixed;
  inset: 0;
  z-index: 10500;
  background: color-mix(in srgb, var(--preview-bg) 90%, transparent);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  cursor: grab;
  user-select: none;
  touch-action: none;
}

.mermaid-viewer.panning {
  cursor: grabbing;
}

.mermaid-viewer-stage {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.mermaid-viewer-host {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  will-change: transform;
}

:deep(.mermaid-viewer-host svg) {
  display: block;
  flex-shrink: 0;
  filter: drop-shadow(0 16px 36px var(--shadow-ink));
}

.mermaid-viewer-hint {
  position: absolute;
  top: 1.25rem;
  left: 50%;
  transform: translateX(-50%);
  font-size: 0.75rem;
  color: var(--text-muted);
  padding: 0.35rem 0.85rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--menu-bg) 78%, transparent);
  border: 1px solid var(--border-color);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  pointer-events: none;
  white-space: nowrap;
}

.mermaid-viewer-toolbar {
  position: absolute;
  bottom: 1.5rem;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.35rem;
  border-radius: 0.75rem;
  background: color-mix(in srgb, var(--menu-bg) 88%, transparent);
  border: 1px solid var(--border-color);
  box-shadow: var(--overlay-shadow);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}

.mv-btn {
  width: 2rem;
  height: 2rem;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 0.5rem;
  background: transparent;
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.mv-btn svg {
  width: 1rem;
  height: 1rem;
}

.mv-btn:hover {
  background: var(--menu-hover);
  color: var(--accent-indigo);
}

.mv-zoom-label {
  min-width: 3.2rem;
  height: 2rem;
  padding: 0 0.4rem;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 0.5rem;
  background: transparent;
  color: var(--text-muted);
  font-size: 0.78rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.mv-zoom-label:hover {
  background: var(--menu-hover);
  color: var(--text-primary);
}

.mv-divider {
  width: 1px;
  height: 1.1rem;
  margin: 0 0.2rem;
  background: var(--border-color);
}

.mermaid-viewer-close {
  position: absolute;
  top: 1.25rem;
  right: 1.25rem;
  width: 2.4rem;
  height: 2.4rem;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border-color);
  border-radius: 0.75rem;
  background: color-mix(in srgb, var(--menu-bg) 88%, transparent);
  color: var(--text-primary);
  cursor: pointer;
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  box-shadow: var(--overlay-shadow);
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.mermaid-viewer-close svg {
  width: 1.1rem;
  height: 1.1rem;
}

.mermaid-viewer-close:hover {
  color: var(--danger);
  border-color: var(--danger-border);
  box-shadow: 0 4px 14px var(--danger-border);
  transform: translateY(-1px);
}
</style>
