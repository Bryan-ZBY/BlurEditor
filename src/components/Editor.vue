<template>
  <div class="editor-container" :class="{ 'is-dark': isDark, 'zen-mode': isZenMode && isPreviewMode }"
    :style="{ '--reading-width': layout.smart ? (layout.columns * layout.size)+'px' : layout.width+'%' }">
    <button v-if="isZenMode && isPreviewMode" class="zen-exit-floating-btn zen-focus"
      :aria-pressed="readingFocus" aria-label="聚焦阅读" v-tip :aria-description="focusHint" aria-keyshortcuts="Alt+R" @click="emit('toggleReadingFocus')">
      <ScanLine/>
    </button>
    <Transition name="fade-scale">
      <button
        v-if="isZenMode && isPreviewMode"
        type="button"
        class="zen-exit-floating-btn"
        v-tip
        aria-label="退出禅模式"
        @click="toggleZenMode"
      >
        <Minimize />
        <span>退出禅模式</span>
      </button>
    </Transition>

    <div class="editor-main">
      <!-- 编辑区域容器 -->
      <div class="editor-area" :class="{'tools-hidden':toolsHidden}"
        :style="{'--bar-height':toolbarHeight+'px'}" @pointermove="nearToolbar">
        <!-- 顶部工具栏 -->
        <button v-if="toolsHidden" class="toolbar-grip" aria-label="显示工具栏" @click="revealTools"><ChevronDown :size="15"/></button>
        <div v-if="!isZenMode" ref="toolbar" class="top-bar" :inert="toolsHidden"
          @keydown.esc="closeToolbarMenu" @keydown.space.stop>
          <div class="top-bar-left">
            <button class="icon-btn" v-tip aria-keyshortcuts="Control+B" aria-label="切换侧栏" :aria-expanded="sidebarWidth > 0" @click="emit('toggleSidebar')"><PanelLeft /></button>
            <slot name="navigation"/>
            <ChapterPath v-if="isPreviewMode && currentSection" :path="sectionPath" :headings="outlineHeadings"
              @jump="handleScrollToHeading({heading:$event})"/>
            <span v-else class="filename">{{ isPreviewMode ? '阅读' : '编辑' }} · {{ currentFile.name }}</span>
          </div>
          <div class="top-bar-right">
            <button v-if="!currentFile.guide && (!isFullscreenPreview || currentFile.content !== currentFile.saved)" class="icon-btn save-action" :disabled="currentFile.saving" @click="emit('save')" v-tip aria-keyshortcuts="Control+S" aria-label="保存到磁盘"><Save /></button>
            <button class="icon-btn" @mousedown.prevent @click="find()" v-tip aria-keyshortcuts="Control+F" aria-label="查找"><Search /></button>
            <!-- 大纲切换 -->
            <button v-if="!sharedSidebar || !sidebarWidth"
              @click="showOutline = !showOutline"
              class="icon-btn"
              :class="{ active: showOutline }" :aria-pressed="showOutline"
              v-tip :aria-label="showOutline ? '关闭大纲' : '显示大纲'" aria-keyshortcuts="Alt+H"
            >
              <ListTree />
            </button>
            <!-- 导出 -->
            <div class="export-wrapper" @keydown="exportKeys" @focusout="leaveExport">
              <button
                ref="exportButton"
                @click="showExportMenu = !showExportMenu"
                class="icon-btn"
                :class="{ active: showExportMenu }"
                :aria-expanded="showExportMenu"
                v-tip aria-label="导出"
              >
                <Download />
              </button>
              <Transition name="menu">
                <div v-if="showExportMenu" class="export-menu">
                  <button class="export-item" @click="showExportMenu = false; emit('saveAs')"><SaveAs />另存为…</button>
                  <div class="export-divider"></div>
                  <button class="export-item" @click="handleExport('md')">
                    <FileDown />
                    <span>下载 Markdown 副本</span>
                  </button>
                  <button class="export-item" @click="handleExport('txt')">
                    <FileText />
                    <span>导出 TXT 文件</span>
                  </button>
                  <button class="export-item" @click="handleExport('richtext')">
                    <Copy />
                    <span>复制为富文本</span>
                  </button>

                  <div class="export-divider"></div>
                  <button class="export-item" @click="handleExport('html')">
                    <FileCode2 />
                    <span>导出离线 HTML</span>
                  </button>
                  <button class="export-item" @click="batchExport"><Download/>批量导出图表 SVG</button>

                </div>
              </Transition>
            </div>
            <template v-if="isPreviewMode">
              <button v-for="item in quickActions" :key="item.id" class="icon-btn quick-action" :aria-label="item.label" @click="runAction(item.id)">
                <component :is="item.icon"/>
              </button>
            </template>
            <button v-if="isPreviewMode" class="icon-btn focus-toggle" :class="{active:readingFocus}"
              :aria-pressed="readingFocus" aria-label="聚焦阅读" v-tip :aria-description="focusHint"
              aria-keyshortcuts="Alt+R" @click="emit('toggleReadingFocus')"><ScanLine/></button>
            <div class="toolbar-popover" @focusout="leavePopover($event,'tools')">
              <button ref="moreButton" class="more-button" :class="{active:showMore}"
                :aria-label="isPreviewMode ? '更多阅读工具' : '更多工具'" v-tip
                :aria-expanded="showMore" @click="toggleTools($event)" @keydown.down.prevent.stop="toggleTools($event,true)">
                <BookOpen v-if="isPreviewMode"/><Ellipsis v-else/>
                <span v-if="isPreviewMode">阅读工具</span><ChevronDown v-if="isPreviewMode" class="down"/>
              </button>
              <ReadingTools v-if="showMore" :model="model" :preview="isPreviewMode" :guide="!!currentFile.guide"
                :compare="isFullscreenPreview && !currentFile.guide && model.blocks.length>0"
                :focus="readingFocus" :map="showMap" :shortcuts="shortcuts" :favorites="favorites" :show-changes="showChanges"
                @pin="pinAction" @info="infoOpen=true" @changes="showChanges=!showChanges" :auto-toolbar="autoToolbar" :mark-count="markItems.length" @marks="openMarks"
                @auto-toolbar="autoToolbar=!autoToolbar" @read="readingMode=$event" @compare="compareCurrent"
                @focus="emit('toggleReadingFocus')" @zen="toggleZenMode" @map="showMap=!showMap"
                @help="emit('openPreviewHelp')" @close="closeToolbarMenu">
                <button class="split-in-menu" aria-label="切换分栏" :aria-pressed="!isFullscreenPreview && isPreviewMode"
                  @click="toggleSplitMode"><Columns2 :size="16"/>切换分栏</button>
              </ReadingTools>
            </div>
            <div class="toolbar-popover" @focusout="leavePopover($event,'settings')">
              <button ref="settingsButton" class="preview-settings-btn" :class="{active:showPreviewSettings}"
                :aria-expanded="showPreviewSettings" v-tip aria-label="预览设置"
                aria-description="阅读排版、代码外观和图表设置" @click="showPreviewSettings=!showPreviewSettings">
                <b>Aa</b><span>排版</span>
              </button>
              <ReadingSettings v-if="showPreviewSettings" :layout="layout" :dark="isDark"
                :outline-layout="outlineLayout" @outline-layout="emit('outline-layout',$event)"
                v-model:chart-theme="chartTheme" v-model:chart-scale="chartScale" v-model:chart-white="chartWhite"
                @close="closeToolbarMenu"/>
            </div>
            <template v-if="currentFile.guide">
              <button @click="toggleSplitMode" class="icon-btn split-action"
                :class="{active:viewMode==='split'}" :aria-pressed="viewMode==='split'"
                v-tip aria-keyshortcuts="Alt+S" aria-label="切换分栏"><Columns2/></button>
              <button class="preview-btn" aria-label="新建" v-tip aria-keyshortcuts="Control+N" @click="emit('new-document')"><Plus/><span>新建</span></button>
            </template>
            <div v-else class="view-modes" role="group" aria-label="文档模式" :data-mode="viewMode">
              <button ref="readButton" class="mode-read" aria-label="阅读" :aria-pressed="viewMode==='read'"
                v-tip :aria-keyshortcuts="viewMode==='edit' ? 'Alt+V' : viewMode==='split' ? 'Alt+S' : null"
                @mousedown.prevent @click="selectMode('read')"><BookOpen/><span>阅读</span></button>
              <button class="split-action" aria-label="切换分栏" :aria-pressed="viewMode==='split'"
                v-tip aria-keyshortcuts="Alt+S" @mousedown.prevent @click="selectMode('split')"><Columns2/><span>分栏</span></button>
              <button class="mode-edit" aria-label="编辑" :aria-pressed="viewMode==='edit'"
                v-tip :aria-keyshortcuts="isPreviewMode ? 'Alt+V' : null" :aria-description="isPreviewMode ? '在此处编辑' : null"
                @mousedown.prevent @click="selectMode('edit')"><SquarePen/><span>编辑</span></button>
            </div>
          </div>
        </div>

        <div class="read-rail" v-if="isPreviewMode"><i :style="{transform:'scaleX('+progress/100+')'}"></i></div>
        <div v-if="currentFile.external" class="conflict-strip" role="alert">
          <AlertTriangle :size="16" />{{ currentFile.external }}
          <button @click="emit('compare-disk')">查看差异</button>
          <button @click="emit('reload')">重新加载</button><button @click="emit('saveAs')">另存为</button>
        </div>
        <form v-if="showFind" class="find-strip" @submit.prevent @keydown.esc.stop="!$event.isComposing && hideFind()">
          <Search :size="15" />
          <input ref="findInput" v-model="needle" placeholder="查找当前文档" aria-label="查找当前文档" @keydown.enter="findEnter" />
          <span v-if="!sourceOnly" aria-live="polite">{{ findStatus }}</span>
          <button v-if="isPreviewMode && needle && !sourceOnly" type="button" class="slice-button"
            :disabled="source!==content" v-tip aria-description="文档切片 · 合并相邻命中，展开上下文" @click="openSlices(needle)">只看相关</button>
          <button v-if="hasSourceHits" type="button" class="source-hit" @click="findInSource(1, true)">在源码中查看 {{ count }} 处</button>
          <button type="button" v-tip aria-label="上一处" @click="findNext(-1)"><ChevronUp /></button>
          <button type="button" v-tip aria-label="下一处" @click="findNext(1)"><ChevronDown /></button>
          <button type="button" v-tip aria-label="关闭查找" @click="hideFind"><X /></button>
        </form>
        <ReferenceStrip v-if="reference!=null" :index="reference" :model="model" :entry="currentFile.entry"
          :theme="exportStyleOptions.chartTheme" @move="reference=$event" @close="closeReference"
          @jump="jumpFromReading" @swap="swapReference"/>
        <HoverPreview :root="previewRef" :outline="outlinePanel?.$el" :model="model" :doc="currentFile" :catalog="catalog" />
        <div v-if="suggestions.length" class="suggestions">
          <button v-for="(item,i) in suggestions" :key="i" :class="{selected:i===selected}" @mousedown.prevent="complete(item)">{{item.label}}</button>
        </div>
        <div class="editor-content" @contextmenu="editorContext" @keydown="completionKey" @focusout="suggestions=[]" @wheel="fontWheel"
          @beforeinput="rememberSelection" @compositionstart="startComposition" @compositionend="finishComposition"
          @paste="paste" @keyup="updateCursor" @click="updateCursor">
          <ActionMenu v-if="inputMenu" :items="inputMenu.items" :anchor="inputMenu" label="编辑操作" @choose="inputCommand" @close="inputMenu=null"/>
          <Transition name="crossfade" @enter="handleEditorViewEnter">
            <div v-if="!isPreviewMode" class="editor-wrapper" key="editor">
              <textarea
                :style="{fontSize:previewFontSize+'px'}" :readonly="currentFile.guide" :value="content"
                ref="editorRef"
                class="editor-textarea custom-scrollbar"
                placeholder="请在此输入 Markdown 内容..."
                @input="handleInput"
                spellcheck="false"
                autocorrect="off"
                autocapitalize="off"
              ></textarea>
            </div>

            <div v-else class="preview-container" :class="{'with-source':sourceWidth}" key="preview">
              <div
                v-show="!isFullscreenPreview"
                class="split-editor-wrapper"
                :style="{ width: splitPosition + '%' }"
              >
                <textarea
                  :style="{fontSize:previewFontSize+'px'}" :readonly="currentFile.guide" :value="content"
                  ref="splitEditorRef"
                  class="editor-textarea split no-scrollbar"
                  placeholder="请在此输入 Markdown 内容..."
                  @input="handleInput"
                  @scroll="scroll.sync($event.target)"
                  spellcheck="false"
                  autocorrect="off"
                  autocapitalize="off"
                ></textarea>
              </div>

              <div
                v-show="!isFullscreenPreview"
                class="resize-handle"
                :class="{ resizing: isResizing }"
                @pointerdown="startResize"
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
                  :class="{ 'smart-measure': layout.smart && isFullscreenPreview && !isZenMode, 'welcome-guide': currentFile.guide && isFullscreenPreview && !isZenMode }"
                  tabindex="0"
                  aria-label="Markdown 预览"
                  :key="currentFile.id"
                  @click="previewClick"
                  @click.alt.capture="markAtPointer"
                  @pointerover="highlightColumn" @pointerout="highlightColumn"
                  @keydown="codeReader.keydown"
                  @keydown.space="$event.target.closest('button') && $event.stopPropagation()"
                  @change="toggleTask"
                  :style="previewTypographyStyle"
                  @wheel="handlePreviewWheel"
                  @pointerdown="readingFocus && cancelPreviewScrollAnimation()"
                  @scroll="handlePreviewScroll"
                ></div>
                <Teleport v-if="guideIntro && isFullscreenPreview && !isZenMode" :to="guideIntro">
                  <span class="guide-actions">
                    <button @click.stop="emit('open-document')"><FileText :size="16"/>打开文档</button>
                    <button @click.stop="readingMode=''"><BookOpen :size="16"/>浏览章节</button>
                    <button @click.stop="emit('openPreviewHelp')"><Keyboard :size="17"/>快捷键</button>
                  </span>
                  <slot name="continue-reading"/>
                </Teleport>
                <FoldPreview v-if="foldedCount" :root="previewRef" :model="model"/>
                <TableSizing :root="previewRef" />
                <Teleport to="body">
                  <dialog v-if="inspectedTable" ref="tableDialog" class="table-dialog" aria-label="表格阅读"
                    :style="{ '--table-size': previewTypographyStyle.fontSize, '--table-font': previewTypographyStyle.fontFamily }"
                    @click.self="tableDialog.close()" @keydown.esc.stop.prevent="!$event.isComposing && tableDialog.close()"
                    @close="inspectedTable=null">
                    <header><strong>表格阅读</strong> {{inspectedTable.block.token.header.length}} 列
                      <button aria-label="关闭表格" data-tip="关闭 Esc" @click="tableDialog.close()"><X :size="18"/></button>
                    </header>
                    <TableReader expanded :block="inspectedTable.block" :original="inspectedTable.table"
                      :entry="currentFile.entry" :theme="exportStyleOptions.chartTheme"/>
                  </dialog>
                </Teleport>
                <ParagraphEdit v-if="isFullscreenPreview && !currentFile.guide" ref="paragraph"
                  :root="previewRef" :model="model" :source="source" :content="content"
                  :size="previewFontSize" @apply="applyParagraph" @pin="pinNote" @compare="compareBlock" @mark="readingMarks.toggle" @action="selectionAction" />
                <SelectionTools v-if="source===content && readingMode==null && peek==null && !mermaidViewer.open"
                  :root="previewRef" :revision="source" :guide="currentFile.guide" :full="isFullscreenPreview"
                  @action="selectionAction"/>
                <ContentMap v-if="showMap && !isZenMode" :root="previewRef" :progress="progress" :matches="matchBlocks" :active-match="activeMatch" :visited="visited" :bookmarks="marks" @jump="mapNavigate" @filter="readingMode=$event" @preview-image="images?.load($event)" />
              </div>
            </div>
          </Transition>
          <ExcerptShelf v-if="shelf.visible && !isZenMode" :shelf="shelf" :reviews="reviews"
            :options="exportStyleOptions" @origin="emit('origin',$event)" @revise="reviseNote" />
        </div>
      </div>

      <!-- 文档大纲 -->
      <button v-if="showOutline && !sharedSidebar && !isZenMode" class="outline-dismiss" ref="outlineDismiss"
        aria-label="收起浮动大纲" @click="showOutline=false"></button>
      <Teleport to="#sidebar-outline" :disabled="!sharedSidebar">
      <DocumentOutline ref="outlinePanel"
        v-if="showOutline && !isZenMode"
        :shared="sharedSidebar"
        :headings="outlineHeadings" :source="source" :key="currentFile.id"
        :is-dark="isDark"
        :active-heading-id="activeHeadingId"
        @notify="(...args)=>emit('notify',...args)" @scrollToHeading="handleScrollToHeading"
      />
      </Teleport>
    </div>

    <details class="backlinks" v-if="references.length && !isZenMode" @toggle="referenceLimit = $event.target.open ? 50 : 0">
      <summary>引用此文档 · {{references.length}}</summary>
      <button v-for="(item,i) in references.slice(0, referenceLimit)" :key="i" @click="emit('visit',item)">{{item.entry.name}} · 第 {{item.line+1}} 行　{{item.preview}}</button>
      <button v-if="referenceLimit && referenceLimit < references.length" @click="referenceLimit += 50">显示更多引用</button>
    </details>
    <footer v-if="!isZenMode" class="document-status">
      <HardDrive :size="14" />
      <span class="status-path" :data-tip="[currentFile.entry?.path,fileStats.characters+' 字符',fileStats.lines+' 行',currentFile.encoding,currentFile.layout ? '混合换行' : currentFile.eol==='\r\n' ? 'CRLF' : currentFile.eol==='\r' ? 'CR' : 'LF'].filter(Boolean).join(' · ')">{{ currentFile.guide ? '使用指南 · 只读' : currentFile.entry?.path || '新建文档' }}</span>
      <span v-if="!isFullscreenPreview && cursor" class="cursor">{{ cursor }}</span>
      <button v-if="shelf.items.length" class="desk-action" aria-live="polite" :aria-pressed="shelf.visible" @click="shelf.visible=!shelf.visible">
        <Pin :size="14"/><span class="pin-count" :key="shelf.items[0].key">摘录 {{shelf.items.length}}</span>
      </button>
      <span v-if="isPreviewMode && markItems.length" class="mark-actions">
        <button v-if="marks.size" class="desk-action" v-tip
          aria-description="单击到下一标记，Shift 单击到上一标记。Alt 单击段落取消标记"
          @click="jumpMark($event.shiftKey ? -1 : 1)"><Bookmark :size="14"/>标记 {{ marks.size }}</button>
        <button class="desk-action" aria-label="管理阅读标记" v-tip @click="openMarks">
          <template v-if="!marks.size">标记待核对</template><ChevronUp :size="14"/>
        </button>
      </span>
      <button v-if="isPreviewMode && foldedCount" class="desk-action" v-tip aria-description="展开所有已折叠的正文章节"
        @click="expandAllSections">展开全部 · {{ foldedCount }}</button>
      <button v-if="isPreviewMode" class="desk-action" v-tip aria-description="章节缩放（Alt + 滚轮）、内容透视与版本变化" @click="readingMode=''">
        <BookOpen :size="14"/>阅读视图
      </button>
      <button v-if="isPreviewMode" class="desk-action" v-tip aria-description="按住 1 代码、2 图表、3 图片、4 表格、5 任务，松开返回" @click="openPeek('')">
        <ScanSearch :size="14"/>快速透视
      </button>
      <button v-if="isPreviewMode" class="map-switch" aria-label="内容地图" :aria-pressed="showMap"
        v-tip :aria-description="showMap ? '隐藏内容地图' : '显示内容地图'" @click="showMap = !showMap"><MapIcon :size="15"/></button>
      <button v-if="isPreviewMode" @click="jumpPercent" v-tip aria-description="跳转到阅读进度">{{ progress }}%</button>
      <span v-if="!isFullscreenPreview" class="characters">{{ fileStats.characters }} 字符</span><span v-if="!isFullscreenPreview" class="lines">{{ fileStats.lines }} 行</span>
      <span class="encoding" v-if="!currentFile.guide && (!isFullscreenPreview || currentFile.encoding!=='UTF-8' || currentFile.layout)">{{ currentFile.encoding }} · {{ currentFile.layout ? '混合换行' : currentFile.eol === '\r\n' ? 'CRLF' : currentFile.eol === '\r' ? 'CR' : 'LF' }}</span>
      <button v-if="!currentFile.guide" class="save-state" :class="{ unsaved: currentFile.content !== currentFile.saved, failed: currentFile.saveFailed }" aria-live="polite" data-tip="保存到磁盘" aria-keyshortcuts="Control+S" @click="emit('save')">
        <Check v-if="currentFile.entry && !currentFile.external && !currentFile.saveFailed && !currentFile.saving && currentFile.content === currentFile.saved" :size="14" aria-hidden="true"/>
        {{ currentFile.saving ? '保存中…' : currentFile.saveFailed ? '保存失败 · 重试' : currentFile.external || (!currentFile.entry || currentFile.content !== currentFile.saved ? '未保存' : '已写入磁盘') }}
      </button>
      <button v-if="!currentFile.guide && !isFullscreenPreview" class="status-save-as" @click="emit('saveAs')">另存为…</button>
    </footer>
    <DocumentInfo v-if="infoOpen" :model="documentModel(currentFile)" :visited="visited" :doc="currentFile" @close="infoOpen=false"/>
    <DocumentSlices v-if="slices" v-bind="slices" :doc="currentFile" :model="model" :theme="exportStyleOptions.chartTheme"
      @close="slices=null" @jump="jumpFromReading" @pin="pinNote"/>
    <ContentPeek v-if="peek" :doc="currentFile" :model="documentModel(currentFile)"
      :line="peek.line" :shortcut="peek.key" :theme="exportStyleOptions.chartTheme" @close="closePeek"/>
    <ReadingMarks v-if="marksOpen" :api="readingMarks" :current="markTarget" :write-note="editingNote"
      @close="marksOpen=false; editingNote=false" @jump="visitMark" @add="readingMarks.toggle(blockByOffset(markTarget))"/>
    <ReadingView v-if="readingMode!=null" :doc="currentFile" :model="documentModel(currentFile)"
      :initial="readingMode" :compare-line="compareLine" :line="readingLine ?? (previewRef?.scrollTop ? currentSection?.line : 0)" :theme="exportStyleOptions.chartTheme" @pin="pinNote"
      :reviews="reviews" @revise="reviseNote"
      @jump="jumpFromReading" @close="readingMode=null; readingLine=null; compareLine=null"/>
    <DiagramEditor v-if="chartEdit" :source="chartEdit.token.text" :theme="chartTheme === 'current' ? theme : chartTheme" :style="{fontSize:previewFontSize+'px'}" :readonly="currentFile.guide" @close="chartEdit=null" @apply="applyDiagram" />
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

        <button v-if="mapWindow" class="media-map" data-tip="点击定位" aria-label="缩略图定位"
          @pointerdown.stop @dblclick.stop @click.stop="mapJump">
          <img alt="" :src="mediaMap.url" draggable="false" />
          <span :style="mapWindow"></span>
        </button>
        <div class="mermaid-viewer-hint">滚轮缩放 · 拖拽移动 · 双击复位 · Esc 关闭</div>

        <div class="mermaid-viewer-toolbar" @pointerdown.stop @dblclick.stop>
          <button v-if="!mediaMap?.single" class="mv-btn" v-tip aria-label="上一张" @click="stepMedia(-1)">‹</button>
          <button v-if="!mediaMap?.single" class="mv-btn" v-tip aria-label="下一张" @click="stepMedia(1)">›</button>
          <button type="button" class="mv-btn" v-tip aria-label="缩小" @click="zoomMermaidViewerStep(1 / 1.25)">
            <Minus />
          </button>
          <button type="button" class="mv-zoom-label" v-tip aria-description="点击复位缩放" @click="fitMermaidViewer">
            {{ Math.round(mermaidViewer.scale * 100) }}%
          </button>
          <button type="button" class="mv-btn" v-tip aria-label="放大" @click="zoomMermaidViewerStep(1.25)">
            <Plus />
          </button>
          <span class="mv-divider"></span>
          <button class="mv-btn" v-tip aria-description="原始大小" @click="zoomMermaidViewerStep(1 / mermaidViewer.scale)">1:1</button>
          <button type="button" class="mv-btn" v-tip aria-label="适配窗口" @click="fitMermaidViewer">
            <Scan />
          </button>
        </div>

        <button
          type="button"
          class="mermaid-viewer-close"
          v-tip aria-label="关闭" aria-keyshortcuts="Escape"
          @pointerdown.stop
          @click.stop="closeMermaidViewer"
        >
          <X />
        </button>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import {
  onBeforeUnmount,
  ref,
  shallowRef,
  reactive,
  computed,
  onMounted,
  onUnmounted,
  watch,
  nextTick,
  getCurrentInstance,
  toRefs
} from 'vue'
import { useBlockScroll } from '../composables/useBlockScroll.js'
import { useReadingFocus } from '../composables/useReadingFocus.js'
import { useReadingMarks } from '../composables/useReadingMarks.js'
import { useReadingToolbar } from '../composables/useReadingToolbar.js'
import { readPosition, saveReadingPosition } from '../composables/useReadingHistory.js'
import { codeReader } from '../utils/codeReader.js'
import { lineStarts, lineOf, uniqueSelection } from '../services/lines.js'
import { searchPreview } from '../services/previewSearch.js'
import { linkTarget } from '../services/sourceLinks.js'
import { localImageLink } from '../services/hoverPreview.js'
import HoverPreview from './HoverPreview.vue'
import { sectionFolds } from '../services/sectionFolds.js'
import { fuzzy, resolvePath, wikiPath } from '../services/search.js'
import { documentModel, resolveHeading } from '../services/structure.js'
import { excerptAnchor, reviewExcerpts, reviseExcerpt } from '../services/excerpts.js'
import { updatePreview, taskOffset, parkPreview } from '../services/renderer.js'
import { diagramSvg, chartAction, allCharts, vector } from '../services/diagrams.js'
import DiagramEditor from './DiagramEditor.vue'
import ParagraphEdit from './ParagraphEdit.vue'
import ActionMenu from './ActionMenu.vue'
import SelectionTools from './SelectionTools.vue'
import ReferenceStrip from './ReferenceStrip.vue'
import DocumentSlices from './DocumentSlices.vue'
import ContentPeek from './ContentPeek.vue'
import { excerpt, quoteSelection } from '../services/reading.js'
import DocumentInfo from './DocumentInfo.vue'
import {usePassages} from '../composables/usePassages.js'
import {Info,CodeXml,GitCompareArrows,Table2,Image as Photo,ListChecks} from '@lucide/vue'
import ContentMap from './ContentMap.vue'
import ReadingView from './ReadingView.vue'
import ReadingMarks from './ReadingMarks.vue'
import ReadingTools from './ReadingTools.vue'
import ReadingSettings from './ReadingSettings.vue'
import { fonts } from '../composables/useReadingLayout.js'
import ExcerptShelf from './ExcerptShelf.vue'
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Columns2,
  Copy,
  Download,
  Ellipsis,
  FileCode2,
  FileDown,
  FileOutput as SaveAs,
  FileText,
  HardDrive,
  Keyboard,
  Pin,
  Bookmark,
  ListTree,
  Map as MapIcon,
  Minimize,
  Minus,
  PanelLeft,
  Plus,
  Save,
  Scan,
  ScanSearch,
  ScanLine,
  Search,
  SquarePen,
  X
} from '@lucide/vue'
import * as fs from '../services/disk.js'
import { previewImages } from '../services/previewMedia.js'
import DocumentOutline from './DocumentOutline.vue'
import ChapterPath from './ChapterPath.vue'
import FoldPreview from './FoldPreview.vue'
import TableReader from './TableReader.vue'
import TableSizing from './TableSizing.vue'
import { highlightColumn, observeTables, revealTableCell, toTSV } from '../services/previewTable.js'

import { exportAsMarkdown, exportAsHTML, exportAsPlainText, copyAsRichText } from '../utils/exportUtils.js'

const props = defineProps({
  content: String,
  currentFile: Object,
  sharedSidebar: Boolean,
  singleFile: Boolean,
  sidebarWidth: Number,
  sourceWidth: Number,
  outlineLayout: String,
  shelf: Object,
  catalog: Object,
  ask: Function,
  isPreviewMode: Boolean,
  isFullscreenPreview: Boolean,
  isZenMode: Boolean,
  readingFocus: Boolean,
  splitPosition: Number,
  isResizing: Boolean,
  isDark: Boolean,
  theme: { type: String, required: true },
  layout: { type: Object, required:true }
})

const emit = defineEmits([
  'undo','redo','outline-layout',
  'update:content',
  'togglePreviewMode',
  'toggleFullscreenPreview',
  'exitPreviewMode',
  'toggleZenMode',
  'toggleReadingFocus',
  'startResize',
  'save',
  'saveAs',
  'toggleSidebar',
  'openLink',
  'reload',
  'compare-disk',
  'pasteImage',
  'openPreviewHelp',
  'notify',
  'visit',
  'origin',
  'checkpoint',
  'open-document',
  'new-document'
])

const editorRef = ref(null)
const splitEditorRef = ref(null)
const previewRef = ref(null)
const guideIntro = ref(null)
const readingMode = ref(null)
const readingLine = ref(null)
const peek=ref(null)
function openPeek(key) {
  const root=previewRef.value
  if (!root || peek.value || mermaidViewer.open) return
  stopPreviewHoldScroll()
  cancelPreviewScrollAnimation()
  const nodes=scroll.blocks
  const y=root.getBoundingClientRect().top+8
  let lo=0, hi=nodes.length
  while (lo<hi) {
    const mid=(lo+hi)>>1
    if (nodes[mid].getBoundingClientRect().bottom<y) lo=mid+1
    else hi=mid
  }
  peek.value={key,line:Number(nodes[lo]?.dataset.sourceLine ?? 0)}
}
function closePeek(line) {
  peek.value=null
  if (Number.isFinite(line)) jumpFromReading(line)
}
function jumpFromReading(line) {
  emit('checkpoint')
  scrollPreviewToLine(line)
}
function pinNote(text, line, mode) {
  const { id, name, entry } = props.currentFile
  const current=documentModel(props.currentFile)
  const anchor=excerptAnchor(current,line,mode)
  if (anchor && !anchor.section && current.references.length) {
    const block=current.blocks.find(b=>b.line===line)
    if (block) text=excerpt([block],current)
  }
  const item = { id, name, entry, line, text, anchor, key:crypto.randomUUID() }
  props.shelf.items = [item, ...props.shelf.items.filter(n => n.id!==id || n.line!==line || n.text!==text)]
  if (slices.value) return
  // Match the shelf's overlay breakpoint. Leave the source visible in narrow readers.
  if (props.isZenMode) notify('已固定到摘录 · ' + props.shelf.items.length + ' 条', 'success')
  else if (previewRef.value?.closest('.editor-content')?.clientWidth > 710) props.shelf.visible = true
}
const editingNote=ref(false), compareLine=ref(null), infoOpen=ref(false)
async function copyImage(image) {
  await image.decode()
  const canvas=document.createElement('canvas')
  if (!image.naturalWidth || image.naturalWidth*image.naturalHeight>32000000) throw new Error('图片过大或无法读取')
  canvas.width=image.naturalWidth
  canvas.height=image.naturalHeight
  canvas.getContext('2d').drawImage(image,0,0)
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  if (!blob) throw new Error('无法转换图片')
  await navigator.clipboard.write([new ClipboardItem({'image/png':blob})])
}
async function selectionAction(action, { text='', block, line, link, image }) {
  if (source.value!==props.content) return
  window.getSelection()?.removeAllRanges()
  if(action==='peek') return openPeek('')
  if(action==='info'){infoOpen.value=true;return}
  if(action==='find' && !text) return find(false)
  if(!block || block.parentElement!==previewRef.value)return
  const offset=Number(block.dataset.offset)
  const token=model.value.blocks.find(b=>b.offset===offset)?.token
  if(!token)return
  const heading=headingById.value.get(block.dataset.outlineId)
  if(action==='mark') return readingMarks.toggle(block)
  if(action==='note'){
    if(!marks.value.has(offset))readingMarks.toggle(block)
    markTarget.value=offset
    editingNote.value=marksOpen.value=true
    return
  }
  if(action==='compare')return compareBlock(offset)
  if(action==='image')return openMedia(image)
  if(action==='open')return link.click()
  if(action==='reveal-link')return emit('openLink', linkTarget(link), !!link.dataset.wiki, 'reveal')
  if(action==='fold')return block.querySelector('.heading-fold')?.click()
  if(['wide','filter','expand'].includes(action))return block.querySelector('[data-table-action="'+action+'"]')?.click()
  if(action==='diff'){
    compareLine.value=readingLine.value=line
    readingMode.value='code'
    return
  }
  if(['copy','raw','url','markdown-link','code','table-copy','section','anchor','image-path','copy-image','reveal'].includes(action)){
    try {
      if(action==='reveal'){
        if (!props.currentFile.entry || !image.hasAttribute('src')) throw new Error('请先打开图片所在文件夹')
        return await fs.manage('reveal',await fs.relative(props.currentFile.entry,image.dataset.local))
      }
      if(action==='copy-image') await copyImage(image)
      else {
        const values={
          copy:()=>text,raw:()=>token.raw.trimEnd(),code:()=>token.text,
          url:()=>linkTarget(link),
          'markdown-link':()=>link.dataset.wiki?'[['+linkTarget(link)+'|'+link.textContent+']]':
            '['+link.textContent.replace(/[\\[\]]/g,'\\$&')+']('+linkTarget(link).replaceAll(' ','%20').replaceAll('(','%28').replaceAll(')','%29')+')',
          'table-copy':()=>toTSV(block.querySelector('table')),
          section:()=>source.value.split('\n').slice(heading.line,heading.end).join('\n'),
          anchor:()=>'#'+heading.id,'image-path':()=>image.dataset.local
        }
        await navigator.clipboard.writeText(values[action]())
      }
      notify('已复制','success')
    } catch(error){ notify((action==='reveal'?'无法定位图片':'复制失败')+' · '+(error.message || error),'error') }
    return
  }
  if (action==='pin') {
    if(text)pinNote(quoteSelection(text),line,'selection')
    else pinNote(token.raw.trimEnd(),line)
  } else if (action==='edit') paragraph.value?.start(block,text)
  else if (action==='slice') openSlices(text.trim(),block)
  else if (action==='find') {
    needle.value=text.trim()
    find(false)
    nextTick(()=>findNext(1))
  } else if (action==='source') {
    const raw=token.raw
    // Double-click can include a space outside the closing Markdown delimiter.
    const match=uniqueSelection(raw,text)
    if (props.isFullscreenPreview) toggleSplitMode()
    nextTick(()=>{
      const input=splitEditorRef.value
      if (!input) return
      const start=offset+(match?.start ?? 0)
      input.focus({preventScroll:true})
      input.setSelectionRange(start,offset+(match?.end ?? 0))
      scroll.reveal(input,start)
      updateCursor({target:input})
    })
  }
}
const reviews=computed(()=>{
  const items=props.shelf.items.filter(n=>n.anchor && n.id===props.currentFile.id)
  if (!items.length || source.value!==props.content) return []
  return reviewExcerpts(items,model.value)
})
function reviseNote(review) {
  if (!reviews.value.includes(review)) return
  props.shelf.items=props.shelf.items.map(n=>n===review.item ? reviseExcerpt(review) : n)
}

// Keep the choice independent of temporary layout changes, including a narrow split.
const outlineChoice = ref(null)
const showOutline = computed({
  get() {
    if (props.sharedSidebar && !props.sidebarWidth) return false
    return outlineChoice.value ?? (props.sharedSidebar && props.singleFile && outlineHeadings.value.length > 0)
  },
  set(open) {
    if (open && props.sharedSidebar && !props.sidebarWidth) emit('toggleSidebar')
    outlineChoice.value = open
  }
})
const outlineDismiss = ref(null)
const outlinePanel = ref(null)
const showMap = ref(localStorage.getItem('mdviewer-content-map') !== 'off')
watch(showMap, enabled => localStorage.setItem('mdviewer-content-map', enabled ? 'on' : 'off'))
const showExportMenu = ref(false)
const showMore = ref(false), moreButton = ref(null), exportButton = ref(null)
function exportKeys(event) {
  const key = event.key
  if (!['ArrowDown','ArrowUp','Home','End'].includes(key)) return
  event.preventDefault()
  event.stopPropagation()
  const root = event.currentTarget
  showExportMenu.value = true
  nextTick(()=>{
    const items = [...root.querySelectorAll('.export-item')]
    const current = items.indexOf(document.activeElement)
    const index = key==='Home' ? 0 : key==='End' || (current<0 && key==='ArrowUp') ? items.length-1
      : (current + (key==='ArrowDown' ? 1 : -1) + items.length) % items.length
    items[index]?.focus()
  })
}
function leaveExport(e) {
  if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) showExportMenu.value=false
}
const showPreviewSettings = ref(false)
const settingsButton = ref(null)
const {
  font:previewFont, size:previewFontSize, line:previewLineHeight,
  shadow:previewTextShadowEnabled, strength:previewTextShadowLevel
} = toRefs(props.layout)

const PREVIEW_SHADOW_NONE_STYLE = {
  '--preview-text-shadow': 'none',
  '--preview-heading-shadow': 'none',
  '--preview-text-filter': 'none',
  '--preview-heading-filter': 'none',
  '--preview-body-color': 'var(--text-primary)',
  '--preview-heading-background': 'none',
  '--preview-heading-fill': 'currentColor'
}
const source = ref(props.content)
const paragraph = ref(null)
function applyParagraph(text) {
  emit('update:content', text)
  source.value = text
}
const model = computed(() => documentModel(props.currentFile, source.value))
const outlineHeadings = computed(() => model.value.headings)
const composing = ref(false)
watch(
  () => [props.content, props.currentFile.id, props.isPreviewMode, composing.value],
  ([text, id, preview, ime], old, cleanup) => {
    if (id !== old[1] || preview !== old[2]) source.value = text
    else if (!ime) {
      const timer = setTimeout(
        () => {
          source.value = text
        },
        text.length > 100000 ? 240 : 120
      )
      cleanup(() => clearTimeout(timer))
    }
  }
)

const activeHeadingId = ref('')
const showChanges=ref(localStorage.getItem('mdv-show-changes')!=='off')
watch(showChanges,v=>localStorage.setItem('mdv-show-changes',v?'on':'off'))
const visited=usePassages(props.currentFile,previewRef,model,activeHeadingId,showChanges)
const activeMatch=shallowRef(null)
const shortcuts=[
  {id:'info',icon:Info,label:'文档信息'},{id:'marks',icon:Bookmark,label:'阅读标记'},
  {id:'changes',icon:GitCompareArrows,label:'只看变化'},{id:'code',icon:CodeXml,label:'只看代码'},
  {id:'table',icon:Table2,label:'只看表格'},{id:'task',icon:ListChecks,label:'只看任务'},
  {id:'image',icon:Photo,label:'只看图片'},{id:'peek',icon:ScanSearch,label:'快速透视'}
]
const favorites=ref((localStorage.getItem('mdv-reading-pins')||'').split(',').filter(id=>shortcuts.some(s=>s.id===id)).slice(0,3))
const quickActions=computed(()=>shortcuts.filter(s=>favorites.value.includes(s.id) && (!props.currentFile.guide || s.id!=='changes')))
function pinAction(id){
  const next=favorites.value.filter(value=>value!==id)
  if(next.length===favorites.value.length){
    if(next.length===3)return notify('最多固定三个操作，请先取消一个。','info')
    next.push(id)
  }
  favorites.value=next
  localStorage.setItem('mdv-reading-pins',next.join(','))
}
function runAction(id){
  if(id==='info')infoOpen.value=true
  else if(id==='marks')openMarks()
  else if(id==='peek')openPeek('')
  else readingMode.value=id
}

const instance = getCurrentInstance()
const getPreviewEl = () => instance?.refs?.previewRef
const folds = sectionFolds(props.currentFile)
const foldedCount = ref(0)
const scroll = useBlockScroll(props, previewRef, splitEditorRef, source, revealSection)
const readingMarks = useReadingMarks(props.currentFile, previewRef, model, notify)
const { marks, items:markItems } = readingMarks
const marksOpen = ref(false), markTarget = ref(null)
function openMarks() {
  const block=readingBlock(previewRef.value)
  markTarget.value=block?.dataset.offset!=null ? Number(block.dataset.offset) : null
  marksOpen.value=true
}
function blockByOffset(offset) {
  return previewRef.value?.querySelector(':scope > [data-offset="'+offset+'"]')
}
function visitMark(offset) {
  const node=blockByOffset(offset)
  if (!node) return
  revealSection(node)
  mapNavigate(node)
}
const focusHint = computed(() => props.readingFocus
  ? '退出聚焦阅读 · Esc 退出，J / K 逐段阅读'
  : '聚焦阅读 · 单击选段，J / K 逐段阅读')
const focusReader = useReadingFocus(previewRef, () => props.readingFocus, scroll, setPreviewScrollTop)
watch([() => props.isZenMode, () => props.isFullscreenPreview], focusReader.keepPosition)

// 预览搜索和滚动状态
let previewHighlightTimer = null
let previewSearch = null
const matchBlocks = shallowRef(null)
let previewSearchTarget = null
const previewSearchActiveIndex = ref(-1)
const previewSearchActiveQuery = ref('')
const previewMatchCount = ref(null)
let previewGSequenceTimer = null
let isPreviewGSequenceArmed = false
let previewScrollAnimationFrame = null
let previewScrollAnimationTarget = null
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
let previewHoldScrollFrame = null
let previewHoldScrollStartTimer = null
let previewHoldScrollDirection = 0
let previewHoldScrollKey = ''
let previewHoldScrollLastTime = null
const PREVIEW_HOLD_SCROLL_START_DELAY = 85
const PREVIEW_HOLD_SCROLL_LINES_PER_SECOND = 18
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

  const intensity = level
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
    '--preview-heading-background':
      'linear-gradient(135deg, var(--text-primary) 0%, var(--accent-indigo) 100%)',
    '--preview-heading-fill': 'transparent'
  }
}

const previewTypographyStyle = computed(() => ({
  '--body-size': previewFontSize.value+'px',
  '--body-leading': previewLineHeight.value,
  fontFamily: fonts[previewFont.value],
  fontSize: `${previewFontSize.value}px`,
  lineHeight: String(previewLineHeight.value),
  ...buildPreviewShadowStyle(previewTextShadowLevel.value, props.isDark)
}))

let indexedText, starts
function linesFor(text) {
  if (indexedText !== text) {
    indexedText = text
    starts = lineStarts(text)
  }
  return starts
}
const fileStats = computed(() => ({
  characters: props.content.length,
  lines: source.value ? linesFor(source.value).length : 0
}))
const progress = ref(0)
const headingById = computed(()=>new Map(outlineHeadings.value.map(h=>[h.id,h])))
const currentSection = computed(()=>headingById.value.get(activeHeadingId.value))
const sectionPath = computed(()=>{
  const path=[]
  for (let h=currentSection.value;h;h=headingById.value.get(h.parent)) path.unshift(h)
  return path
})
let headingNodes = []
let visibleHeadings = []
// Capture the text at the reading line before Vue applies a new text measure.
// For diagrams and tables keep the same relative point within the block.
watch([previewFont,previewFontSize,previewLineHeight,showOutline,
  () => props.layout.smart, () => props.layout.columns, () => props.layout.width,
  () => props.outlineLayout, () => props.sidebarWidth, () => props.sourceWidth], (_, __, cleanup) => {
  const root = previewRef.value
  if (!root || !root.scrollTop || !props.isFullscreenPreview) return
  const y = root.getBoundingClientRect().top + root.clientHeight * .24
  const block = scroll.blockAtHeight(y)
  if (!block) return
  const box = block.getBoundingClientRect()
  const ratio = Math.max(0, Math.min(1, (y - box.top) / Math.max(1,box.height)))
  const range = document.caretRangeFromPoint?.(box.left + 12,y)
  const useText = range?.startContainer.nodeType===Node.TEXT_NODE && block.contains(range.startContainer)
  const position = () => {
    const rect = useText && range.getBoundingClientRect()
    if (rect?.height) return rect.top
    const r = block.getBoundingClientRect()
    return r.top + ratio*r.height
  }
  const top = position()
  let stale = false
  cleanup(()=>{ stale = true })
  nextTick(()=>{
    if (stale || block.parentElement!==previewRef.value || !block.isConnected) return
    root.scrollTop += position()-top
    updateActiveHeadingFromScroll()
  })
})
function indexVisibleBlocks() {
  foldedCount.value = folds.count
  visibleHeadings = folds.count ? headingNodes.filter(h => !h.closest('[data-section-hidden]')) : headingNodes
  scroll.refreshBlocks(folds.count)
}
function refreshFolds(anchor, top, opening = true) {
  indexVisibleBlocks()
  if (anchor) previewRef.value.scrollTop += anchor.getBoundingClientRect().top - top
  focusReader.refresh()
  updateActiveHeadingFromScroll()
  previewSearch?.follow()
  if (opening) nextTick(fitAllMermaidCharts)
}
function revealSection(node, includeHeading = false) {
  if (folds.reveal(node, includeHeading)) refreshFolds()
}
function toggleSection(button) {
  cancelPreviewScrollAnimation()
  const heading = button.parentElement
  const top = heading.getBoundingClientRect().top
  folds.toggle(button)
  refreshFolds(heading, top, button.getAttribute('aria-expanded') === 'true')
  focusReader.aim(heading)
}
function expandAllSections() {
  const el = previewRef.value
  const anchor = scroll.blockAtHeight(el.getBoundingClientRect().top + el.clientHeight * .25)
  const top = anchor?.getBoundingClientRect().top
  folds.expandAll()
  refreshFolds(anchor, top)
  el.focus({preventScroll:true})
}
function updateActiveHeadingFromScroll() {
  const el = previewRef.value
  if (!el) return
  const max = el.scrollHeight - el.clientHeight
  progress.value = max > 0 ? Math.round((el.scrollTop * 100) / max) : 100
  const limit = el.getBoundingClientRect().top + (el.scrollTop ? el.clientHeight * 0.22 : 0)
  let lo = 0,
    hi = visibleHeadings.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (visibleHeadings[mid].getBoundingClientRect().top <= limit) lo = mid + 1
    else hi = mid
  }
  activeHeadingId.value = visibleHeadings[Math.max(0, lo - 1)]?.id || ''
}

const exportStyleOptions = computed(() => {
  return {
    themeMode: props.theme,
    chartTheme: chartTheme.value === 'current' ? props.theme : chartTheme.value,
    entry: props.currentFile.entry,
    onNotify: notify,
    previewFont: previewFont.value,
    previewFontSize: previewFontSize.value,
    previewLineHeight: previewLineHeight.value,
    previewPageWidth: props.layout.width,
    previewColumns: props.layout.smart ? props.layout.columns : null,
    codeStyle: props.layout.code,
    includeTableOfContents: true,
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

const referenceLimit = ref(0)
const references = computed(() => props.catalog.references.value.get(props.currentFile.entry?.path) || [])
const suggestions = ref([]), selected = ref(0)
let completion
function suggest(input) {
  selected.value = 0
  suggestions.value = []
  const end = input.selectionStart
  const match = /\[\[([^\]\n|]*)$/.exec(input.value.slice(Math.max(0, end - 180), end))
  if (!match) return
  completion = { input, start: end - match[1].length, end }
  const [path, anchor] = match[1].split('#')
  const files = props.catalog.files.value
  const from = props.currentFile.entry?.path || ''
  const entries = files.map(f=>f.entry)
  if (anchor != null) {
    let matches
    try { matches = resolvePath(from,path,true,entries) } catch { return }
    const target = matches.length===1 && files.find(f=>f.entry===matches[0])
    const headings = path ? target?.headings || [] : outlineHeadings.value
    suggestions.value = fuzzy(headings, anchor, h => h.key || h.text, 7).map(h => ({
      label: h.text,
      value: path + '#' + h.id
    }))
  } else {
    suggestions.value = fuzzy(files, path, f => f.key, 7).map(f => ({
      label: f.entry.path,
      value: wikiPath(from,f.entry,entries)
    }))
  }
}
function complete(item) {
  const { input, start, end } = completion
  input.setRangeText(
    item.value + ']]',
    start,
    end + (input.value.slice(end, end + 2) === ']]' ? 2 : 0),
    'end'
  )
  suggestions.value = []
  emit('update:content', input.value)
  input.focus()
}
function completionKey(e) {
  if (!suggestions.value.length || e.isComposing) return
  if (!['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) return
  e.preventDefault()
  e.stopPropagation()
  if (e.key === 'Escape') suggestions.value = []
  else if (e.key === 'Enter' || e.key === 'Tab') complete(suggestions.value[selected.value])
  else
    selected.value =
      (selected.value + (e.key === 'ArrowUp' ? -1 : 1) + suggestions.value.length) % suggestions.value.length
}
let beforeInput
function selectionOf(input) {
  return { start: input.selectionStart, end: input.selectionEnd, top: input.scrollTop }
}
const inputMenu=shallowRef(null)
function editorContext(event){
  const el=event.target
  if(!el.matches('.editor-textarea') || composing.value)return
  event.preventDefault()
  const {start,end}=selectionOf(el)
  const items=[
    {id:'undo',label:'撤销',keys:'Ctrl+Z'},{id:'redo',label:'重做',keys:'Ctrl+Y'},
    {id:'cut',label:'剪切',keys:'Ctrl+X',section:true,disabled:start===end},
    {id:'copy',label:'复制',keys:'Ctrl+C',disabled:start===end},
    {id:'paste',label:'粘贴文本',keys:'Ctrl+V'},
    {id:'all',label:'全选',keys:'Ctrl+A',section:true},{id:'find',label:'查找',keys:'Ctrl+F'}
  ].filter(item=>!el.readOnly || ['copy','all','find'].includes(item.id))
  const r=el.getBoundingClientRect()
  inputMenu.value={x:event.clientX||r.left+10,y:event.clientY||r.top+10,origin:el,items,start,end,value:el.value}
}
async function inputCommand(id){
  const {origin:el,start,end,value}=inputMenu.value
  el.focus({preventScroll:true})
  if(id==='all')return el.select()
  if(id==='find')return find()
  if(id==='undo'||id==='redo')return emit(id)
  try{
    if(id==='copy'||id==='cut')await navigator.clipboard.writeText(value.slice(start,end))
    if(id==='copy')return
    const insert=id==='paste'?await navigator.clipboard.readText():''
    if(!el.isConnected || el.readOnly || el.value!==value || composing.value || el.selectionStart!==start || el.selectionEnd!==end)
      return notify('内容或选区已变化，请重试','warning')
    rememberSelection({target:el})
    el.setRangeText(insert,start,end,'end')
    handleInput({target:el})
  }catch{notify('无法访问剪贴板，请使用键盘快捷键','warning')}
}
function rememberSelection(e) {
  if (!composing.value && e.target.classList.contains('editor-textarea')) {
    // A keystroke can arrive before the view transition's after-enter callback.
    // The live caret takes precedence over a saved position in that case.
    restored = true
    beforeInput = selectionOf(e.target)
  }
}
function startComposition(e) {
  if (!e.target.classList.contains('editor-textarea')) return
  rememberSelection(e)
  composing.value = e.target.composing = true
}
function finishComposition(e) {
  if (!composing.value || !e.target.classList.contains('editor-textarea')) return
  composing.value = e.target.composing = false
  handleInput(e)
}
function restoreSelection(selection) {
  const el = getVisibleEditorEl()
  if (!selection || !el?.clientWidth) return
  restored = true
  el.setSelectionRange(selection.start, selection.end)
  el.scrollTop = selection.top
  updateCursor({ target: el })
}
const handleInput = e => {
  if (composing.value) return
  suggest(e.target)
  emit('update:content', e.target.value, {
    before: beforeInput, after: selectionOf(e.target), typing: e.inputType === 'insertText'
  })
  beforeInput = null
  updateCursor(e)
}

function handlePreviewScroll(e) {
  onToolbarScroll(e.target)
  lastClicked = null
  if (landing && !previewScrollAnimationFrame && Math.abs(e.target.scrollTop-landing.top)>1)
    landing = null
  previewSearch?.follow()
  if (!props.isFullscreenPreview) scroll.sync(e.target)
  updateActiveHeadingFromScroll()
  rememberPosition()
}

function handlePreviewWheel(event) {
  stopPreviewHoldScroll()
  cancelPreviewScrollAnimation()
  if (!event?.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !event.deltaY) return
  event.preventDefault()
  if (event.deltaY < 0 || readingMode.value != null) return
  const block = event.target.closest('[data-source-line]')
  readingLine.value = block ? Number(block.dataset.sourceLine) : currentSection.value?.line
  readingMode.value = 'zoom'
}

const viewMode = computed(() => !props.isPreviewMode ? 'edit' : props.isFullscreenPreview ? 'read' : 'split')
function selectMode(mode) {
  if (mode === viewMode.value) {
    // On compact toolbars the active split button doubles as the return to reading.
    if (mode === 'split' && !readButton.value?.offsetWidth) toggleSplitMode()
    return
  }
  if (mode === 'edit') return emit('exitPreviewMode')
  if (!props.isPreviewMode) emit('togglePreviewMode')
  if ((mode === 'read') !== props.isFullscreenPreview) emit('toggleFullscreenPreview')
}
const readButton = ref(null)
const toggleZenMode = () => emit('toggleZenMode')
function toggleTools(event, force = false) {
  showMore.value = force || !showMore.value
  if (showMore.value && !event.detail) {
    const root = event.currentTarget.parentElement
    nextTick(() => root.querySelector('.reading-tools button:enabled')?.focus())
  }
}
function leavePopover(event, type) {
  if (!event.relatedTarget || event.currentTarget.contains(event.relatedTarget)) return
  if (type === 'tools') showMore.value = false
  else showPreviewSettings.value = false
}
function closeToolbarMenu(event) {
  const trigger = showMore.value ? moreButton : showPreviewSettings.value ? settingsButton :
    showExportMenu.value ? exportButton : null
  if (!trigger) return
  event?.stopPropagation()
  trigger.value?.focus({ preventScroll:true })
  showMore.value = showPreviewSettings.value = showExportMenu.value = false
}
watch([() => props.isPreviewMode, () => props.isZenMode], () => {
  showMore.value = showPreviewSettings.value = showExportMenu.value = false
})
const toggleOutline = () => {
  showOutline.value = !showOutline.value
}
const startResize = e => emit('startResize', e)

const toggleSplitMode = () => {
  if (!props.isPreviewMode) {
    emit('togglePreviewMode')
  } else {
    emit('toggleFullscreenPreview')
  }
}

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
    const parts = viewBox
      .split(/\s+/)
      .map(item => Number.parseFloat(item))
      .filter(item => Number.isFinite(item))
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
  wrappers.forEach(wrapper => {
    if (!wrapper.closest('[data-section-hidden]')) fitMermaidToContainer(wrapper)
  })
}

const chartEdit = ref(null)
const chartScale = ref(2)
const chartWhite = ref(false)
const chartTheme = ref('current')
const pendingCharts = new WeakMap()

function showSource(block) {
  const start = Number(block.dataset.offset)
  const token = model.value.blocks.find(b => b.offset === start)?.token
  if (!token || token.type !== 'code' || token.text !== block.querySelector('code').textContent) {
    notify('嵌套图表请在分栏模式中直接编辑。', 'warning')
    return
  }
  chartEdit.value = { start, token, doc: props.currentFile.id }
}

function insertDiagram() {
  if (props.currentFile.guide) return
  const start = props.isFullscreenPreview
    ? props.content.length
    : (getVisibleEditorEl()?.selectionStart ?? props.content.length)
  chartEdit.value = {
    start,
    token: { raw: '', text: 'flowchart LR\n  A[开始] --> B[完成]' },
    doc: props.currentFile.id,
    original: props.content
  }
}

function applyDiagram(text) {
  const { start, token, doc, original } = chartEdit.value
  if (
    (original != null && original !== props.content) ||
    props.currentFile.id !== doc ||
    props.content.slice(start, start + token.raw.length) !== token.raw
  ) {
    notify('原文已变化，请重新打开图表。', 'warning')
    return
  }
  const fence = String.fromCharCode(96).repeat(
    Math.max(3, ...Array.from(text.matchAll(/^\x60+/gm), m => m[0].length + 1))
  )
  const inserting = original != null
  const before = inserting && start > 0 ? '\n\n' : ''
  const after = inserting ? '\n\n' : token.raw.match(/\n+$/)?.[0] || ''
  const replacement = before + fence + 'mermaid\n' + text + '\n' + fence + after
  emit(
    'update:content',
    props.content.slice(0, start) + replacement + props.content.slice(start + token.raw.length)
  )
  chartEdit.value = null
  if (inserting && !props.isFullscreenPreview)
    nextTick(() => {
      const editor = getVisibleEditorEl()
      if (!editor) return
      editor.focus()
      editor.setSelectionRange(start + replacement.length, start + replacement.length)
      updateCursor({ target: editor })
    })
}

async function drawChart(block, theme) {
  if (block.dataset.renderTheme === theme) {
    pendingCharts.delete(block)
    return
  }
  if (!block.isConnected || pendingCharts.get(block) === theme) return
  const code = block.querySelector('pre code')
  if (!code) return
  pendingCharts.set(block, theme)
  const text = code.textContent
  const wrapper = document.createElement('div')
  try {
    const svg = await diagramSvg(text, theme)
    if (!block.isConnected || pendingCharts.get(block) !== theme) return
    wrapper.className = 'mermaid-wrapper'
    wrapper.innerHTML = '<div class="mermaid-chart">' + svg + '</div><div class="chart-tools"></div>'
    const tools = wrapper.lastElementChild
    for (const [action, title] of Object.entries({
      edit: '源码',
      source: '复制源码',
      copy: '复制图片',
      svg: 'SVG',
      png: 'PNG',
      zoom: '全屏'
    })) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = title
      button.dataset.tip = action === 'zoom' ? '全屏查看图表' : title
      button.onclick = async () => {
        if (action === 'zoom') return openMermaidViewer(wrapper)
        if (action === 'edit') return showSource(block)
        try {
          await chartAction(
            action,
            wrapper.querySelector('svg'),
            text,
            props.currentFile.name + '-图表',
            chartScale.value,
            chartWhite.value
          )
          if (action === 'copy' || action === 'source') copied(button)
        } catch (e) {
          notify(e.message || '无法导出，请尝试 SVG', 'error')
        }
      }
      tools.append(button)
    }
    wrapper.firstElementChild.ondblclick = () => openMermaidViewer(wrapper)
    if (matchBlocks.value?.has(block)) clearPreviewSearchHighlight()
    block.querySelector('pre').hidden = true
    block.querySelector('.code-block-header').hidden = true
  } catch (error) {
    if (!block.isConnected || pendingCharts.get(block) !== theme) return
    wrapper.className = 'mermaid-error'
    wrapper.textContent = error.message || '图表渲染失败'
    block.querySelector('pre').hidden = false
    block.querySelector('.code-block-header').hidden = false
    const edit = document.createElement('button')
    edit.textContent = '编辑源码'
    edit.onclick = () => showSource(block)
    wrapper.prepend(edit)
  } finally {
    if (pendingCharts.get(block) === theme) pendingCharts.delete(block)
  }
  block.querySelector('.mermaid-wrapper,.mermaid-error')?.remove()
  block.dataset.renderTheme = theme
  block.append(wrapper)
  requestAnimationFrame(() => {
    fitMermaidToContainer(wrapper)
    updateActiveHeadingFromScroll()
  })
}
const chartObserver = new IntersectionObserver(
  entries => {
    for (const { target, isIntersecting } of entries)
      if (isIntersecting) {
        chartObserver.unobserve(target)
        drawChart(target, chartTheme.value === 'current' ? props.theme : chartTheme.value)
      }
  },
  { rootMargin: '800px' }
)
function renderMermaid() {
  chartObserver.disconnect()
  const blocks = previewRef.value.querySelectorAll('.mermaid-source')
  for (const block of blocks) {
    const theme = chartTheme.value === 'current' ? props.theme : chartTheme.value
    if (blocks.length < 5) drawChart(block, theme)
    else chartObserver.observe(block)
  }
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

const mediaMap = ref(null)
const mapWindow = computed(() => {
  const { scale, x, y } = mermaidViewer
  const stage = mermaidViewerStageRef.value
  const map = mediaMap.value
  if (!map || !stage) return null
  const width = scale * map.width,
    height = scale * map.height
  const w = stage.clientWidth / width,
    h = stage.clientHeight / height
  if (w >= 1 && h >= 1) return null
  return {
    width: w * 100 + '%',
    height: h * 100 + '%',
    left: (0.5 - x / width - w / 2) * 100 + '%',
    top: (0.5 - y / height - h / 2) * 100 + '%'
  }
})
function mapJump(event) {
  const rect = event.currentTarget.getBoundingClientRect()
  mermaidViewer.x =
    (0.5 - (event.clientX - rect.left) / rect.width) * mediaMap.value.width * mermaidViewer.scale
  mermaidViewer.y =
    (0.5 - (event.clientY - rect.top) / rect.height) * mediaMap.value.height * mermaidViewer.scale
}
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

function openMedia(img) {
  if (!img.naturalWidth || !img.naturalHeight) return
  const clone = img.cloneNode(true)
  startViewer({ wrapper: img, svg: clone, width: img.naturalWidth, height: img.naturalHeight })
}
async function openLinkedImage(link, href) {
  let url
  try {
    const image = new Image()
    url = URL.createObjectURL(await fs.imageBlob(props.currentFile.entry, href))
    image.src = url
    await image.decode()
    if (!link.isConnected || mermaidViewer.open) return
    startViewer({ wrapper:link, svg:image, width:image.naturalWidth, height:image.naturalHeight, url })
    url = null
  } catch {
    notify('无法读取图片，请检查文件路径和文件夹权限。', 'warning')
  } finally {
    if (url) URL.revokeObjectURL(url)
  }
}
async function stepMedia(step) {
  const state = mermaidViewerState
  if (!state || state.url) return
  const nodes = Array.from(previewRef.value.querySelectorAll(state.chart ? '.mermaid-wrapper' : 'img[src],img[data-local]'))
  if (nodes.length < 2) return
  const next = nodes[(nodes.indexOf(state.wrapper) + step + nodes.length) % nodes.length]
  if (!state.chart) {
    await images?.load(next)
    try { await next.decode() }
    catch { if (state===mermaidViewerState) notify('无法加载图片','warning'); return }
    if (state!==mermaidViewerState || !next.isConnected) return
  }
  closeMermaidViewer()
  nextTick(() => (state.chart ? openMermaidViewer(next) : openMedia(next)))
}
function openMermaidViewer(wrapper) {
  const chart = wrapper.querySelector('.mermaid-chart')
  const svg = chart?.querySelector('svg')
  if (!chart || !svg || mermaidViewer.open) return

  const size = getMermaidSvgSize(svg)
  const width = Math.max(1, Math.round(size?.width || 800))
  const height = Math.max(1, Math.round(size?.height || 600))

  startViewer({ wrapper, chart, svg, width, height, prevStyle: svg.getAttribute('style') })
}
function startViewer(state) {
  mermaidViewerState = state
  const { svg, width, height } = state
  mediaMap.value = {
    width,
    height,
    single: !!state.url,
    url: state.chart ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(vector(svg)) : svg.src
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
  mediaMap.value = null
  window.removeEventListener('keydown', handleMermaidViewerKeydown, true)

  const state = mermaidViewerState
  mermaidViewerState = null
  mermaidViewerDrag = null
  if (!state) return

  if (state.url) URL.revokeObjectURL(state.url)
  if (!state.chart) state.svg.remove()
  else if (state.svg.isConnected && state.chart.isConnected) {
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
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    e.stopPropagation()
    return stepMedia(e.key === 'ArrowLeft' ? -1 : 1)
  }
  if (!mermaidViewer.open || e.key !== 'Escape') return
  e.preventDefault()
  e.stopPropagation()
  closeMermaidViewer()
}

function fitMermaidViewer() {
  const stage = mermaidViewerStageRef.value
  const svg = mermaidViewerState?.svg
  if (!stage || !svg) return

  const size = mermaidViewerState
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

  updatePreview(previewRef.value, model.value, !props.currentFile.guide)
  if (props.currentFile.guide) guideIntro.value = previewRef.value.querySelector(':scope > h1 + p')
  headingNodes = Array.from(previewRef.value.querySelectorAll('[data-outline-id]'))
  folds.attach(previewRef.value, headingNodes)
  readingMarks.sync()
  indexVisibleBlocks()
  loadImages()
  renderMermaid()
  restorePosition()
  fitAllMermaidCharts()
  focusReader.refresh()
  updateActiveHeadingFromScroll()
  return true
}

function schedulePreviewPostRender() {
  // The view is replaced in the same Vue update. One frame covers all
  // changes in that update, and source-only editing needs no preview work.
  if (!props.isPreviewMode || previewPostRenderFrame) return
  previewPostRenderFrame = requestAnimationFrame(() => {
    previewPostRenderFrame = null
    runPreviewPostRender()
  })
}

function handleEditorViewEnter() {
  if (!props.isPreviewMode) restorePosition()
}

onMounted(() => {
  window.addEventListener('resize', mermaidResizeHandler)
})

onUnmounted(() => {
  if (previewPostRenderFrame) {
    window.cancelAnimationFrame(previewPostRenderFrame)
    previewPostRenderFrame = null
  }
  if (mermaidViewerState?.url) URL.revokeObjectURL(mermaidViewerState.url)
  chartObserver.disconnect()
  window.removeEventListener('resize', mermaidResizeHandler)
  window.removeEventListener('keydown', handleMermaidViewerKeydown, true)
  mermaidViewerState = null
  mermaidViewerDrag = null
})

watch(
  () => [
    props.currentFile.id,
    props.currentFile.entry,
    source.value,
    chartTheme.value,
    props.isPreviewMode,
    props.isFullscreenPreview,
    props.theme
  ],
  () => {
    schedulePreviewPostRender()
  },
  { immediate: true }
)

function batchExport() {
  showExportMenu.value = false
  const tokens = documentModel(props.currentFile).blocks.map(b => b.token)
  allCharts(tokens, chartTheme.value === 'current' ? props.theme : chartTheme.value).catch(e =>
    notify(e.message, 'error')
  )
}
function resizeType(delta) {
  previewFontSize.value = String(delta ? Math.max(10, Math.min(38, Number(previewFontSize.value) + delta)) : 16)
}
function fontWheel(e) {
  if (!e.ctrlKey || !e.deltaY || mermaidViewer.open) return
  e.preventDefault()
  resizeType(-Math.sign(e.deltaY))
}
function keyActions(e) {
  if (!e.ctrlKey || e.isComposing || document.querySelector('dialog[open]')) return
  if (['0', '+', '=', '-'].includes(e.key)) {
    e.preventDefault()
    resizeType(e.key === '0' ? 0 : e.key === '-' ? -1 : 1)
  }
}
// Only an explicit switch to split view should move focus from the reader.
watch(() => props.isFullscreenPreview, (full, wasFull) => {
  if (!wasFull || full || !props.isPreviewMode || props.currentFile.guide) return
  const selection = window.getSelection()
  const block = selection?.anchorNode?.parentElement?.closest('[data-source-line]')
  if (!selection?.isCollapsed && block && previewRef.value?.contains(block))
    scrollToLine(Number(block.dataset.sourceLine))
  else if (previewRef.value) {
    const here = readingTarget(previewRef.value)
    if (here) splitEditorRef.value?.setSelectionRange(here.start,here.end)
  }
})

let positionTimer,
  restored = false
// Measure from the same screen position with the toolbar shown or hidden.
function headingOffset(el, heading) {
  const extra = el.closest('.tools-hidden') ? toolbarHeight.value : 0
  return heading.getBoundingClientRect().top - el.getBoundingClientRect().top - extra
}
function savePosition() {
  clearTimeout(positionTimer)
  const el = previewRef.value
  const input = getVisibleEditorEl()
  const saved = props.currentFile.position || {}
  if (el && restored) {
    const h = headingNodes.find(node => node.id === activeHeadingId.value)
    saved.id = h?.id
    saved.section = currentSection.value?.text.slice(0,96)
    saved.offset = h ? headingOffset(el, h) : 0
    saved.fits = el.scrollHeight <= el.clientHeight
    saved.ratio = el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)
  }
  if (input?.clientWidth && !props.isFullscreenPreview) {
    saved.start = input.selectionStart
    saved.end = input.selectionEnd
    saved.top = input.scrollTop
  }
  saved.outline = outlineChoice.value
  props.currentFile.position = saved
  if (restored) saveReadingPosition(props.currentFile.entry, saved)
}
function rememberPosition() {
  clearTimeout(positionTimer)
  positionTimer = setTimeout(savePosition, 120)
}
function restorePosition() {
  if (restored) return
  restored = true
  const saved = props.currentFile.position
  if (!saved) return
  const el = previewRef.value
  if (!props.isPreviewMode && editorRef.value && editTarget) {
    const input = editorRef.value
    const {start,end} = editTarget
    editTarget = null
    input.setSelectionRange(start,end)
    scroll.reveal(input,start)
    updateCursor({target:input})
    return
  }
  if (el && previewOffset != null) {
    const block = scroll.blockAtLine(lineOf(linesFor(props.content),previewOffset))
    previewOffset = null
    if (block) {
      revealSection(block)
      el.scrollTop = getPreviewTargetScrollTop(el,block)
      focusReader.aim(block)
      if (!props.isFullscreenPreview) scroll.sync(el,true)
      return
    }
  }
  if (el) {
    const h = headingNodes.find(node => node.id === saved.id)
    revealSection(h)
    if (h && Number.isFinite(saved.offset)) el.scrollTop += headingOffset(el, h) - saved.offset
    else el.scrollTop = (saved.ratio || 0) * (el.scrollHeight - el.clientHeight)
    revealTools()
  }
  const input = getVisibleEditorEl()
  if (input?.clientWidth && saved.start != null) {
    input.setSelectionRange(saved.start, saved.end)
    input.scrollTop = saved.top || 0
  }
}
async function jumpPercent() {
  const value = await props.ask({
    title: '跳转到阅读进度',
    message: '输入 0 到 100 之间的百分比',
    initial: String(progress.value),
    ok: '跳转'
  })
  const el = previewRef.value
  if (el && value != null && String(value).trim()) {
    const percent = Number(value)
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) return notify('请输入 0 到 100 之间的百分比', 'warning')
    el.scrollTop = ((el.scrollHeight - el.clientHeight) * percent) / 100
  }
}
props.currentFile.position ||= readPosition(props.currentFile.entry)
outlineChoice.value = props.currentFile.position?.outline ?? null
watch(outlineChoice, rememberPosition)
// Capture the old view before Vue replaces it. A selection or focused passage
// wins over the viewport anchor. Never move the caret on a simple double click.
let editTarget, previewOffset, entrySelection, lastClicked, landing
function readingBlock(root) {
  const selection = window.getSelection()
  const selected = !selection.isCollapsed && selection.anchorNode?.parentElement?.closest('[data-offset]')
  const box = root.getBoundingClientRect()
  function visible(node) {
    if (!node || node.parentElement !== root || node.hasAttribute('data-section-hidden')) return false
    const r = node.getBoundingClientRect()
    return r.bottom > box.top && r.top < box.bottom
  }
  const focused = root.querySelector(':scope > [data-reading-current]')
  return [selected,focused,lastClicked,landing?.block].find(visible)
    || scroll.blockAtHeight(box.top + root.clientHeight * .25)
}
function readingTarget(root) {
  const node = readingBlock(root)
  if (!node) return
  const selection = window.getSelection()
  const offset = Number(node.dataset.offset)
  const raw = !selection.isCollapsed && node.contains(selection.anchorNode) &&
    model.value.blocks.find(b=>b.offset===offset)?.token.raw
  const match = raw && uniqueSelection(raw,selection.toString())
  return { start:offset+(match?.start || 0), end:offset+(match?.end || 0) }
}
watch(
  () => props.isPreviewMode,
  preview => {
    if (!preview && previewRef.value) {
      const split = splitEditorRef.value
      editTarget = split?.clientWidth ? selectionOf(split) : readingTarget(previewRef.value)
      entrySelection = editTarget
    } else if (preview && editorRef.value && entrySelection) {
      const input = editorRef.value
      if (input.selectionStart !== entrySelection.start || input.selectionEnd !== entrySelection.end)
        previewOffset = input.selectionStart
      entrySelection = null
    }
    savePosition()
    restored = false
  }
)
onMounted(() => {
  window.addEventListener('keydown', keyActions)
  window.addEventListener('pagehide', savePosition)
  if (!props.isPreviewMode) restorePosition()
})
onBeforeUnmount(() => {
  savePosition()
  clearPreviewSearchHighlight()
  if (previewRef.value && !props.currentFile.guide) {
    parkPreview(previewRef.value)
  }
  window.removeEventListener('keydown', keyActions)
  window.removeEventListener('pagehide', savePosition)
})
const showFind = ref(false)
const findInput = ref(null)
const needle = ref('')
const cursor = ref('')
const count = computed(() => {
  const term = needle.value.toLowerCase()
  if (!term) return 0
  const text = props.content.toLowerCase()
  let n = 0
  for (let at = text.indexOf(term); at >= 0; at = text.indexOf(term, at + term.length)) n++
  return n
})
const previewHits = computed(() => props.isPreviewMode && previewSearchActiveQuery.value === needle.value.toLowerCase()
  ? previewMatchCount.value : null)
const hasSourceHits = computed(() => props.isFullscreenPreview && previewHits.value != null && count.value > previewHits.value)
const sourceOnly = computed(() => hasSourceHits.value && previewHits.value === 0)
const findStatus = computed(() => {
  if (previewHits.value > 0 && previewSearchActiveIndex.value >= 0)
    return (previewSearchActiveIndex.value + 1) + ' / ' + previewHits.value
  if (props.isPreviewMode && needle.value && previewHits.value == null && !count.value)
    return '按 Enter 查正文'
  return (props.isPreviewMode && count.value ? '源码 ' : '') + count.value + ' 处'
})
watch([needle, source, () => props.isPreviewMode], () => clearPreviewSearchHighlight(), { flush: 'sync' })
function findEnter(e) {
  if (e.isComposing) return
  e.preventDefault()
  findNext(e.shiftKey ? -1 : 1)
}

const reference = ref(null)
const toolbarAvailable = computed(() => props.isFullscreenPreview && props.isPreviewMode && !props.isZenMode &&
  !showPreviewSettings.value && !showMore.value && !showExportMenu.value && !showFind.value &&
  reference.value==null && !props.currentFile.external && !props.isResizing && !marksOpen.value)
const { enabled:autoToolbar, toolbar, hidden:toolsHidden, height:toolbarHeight, reveal:revealTools,
  onScroll:onToolbarScroll } = useReadingToolbar(previewRef, toolbarAvailable)
function nearToolbar(event) {
  if (toolsHidden.value && !event.buttons && event.pointerType==='mouse' &&
      event.clientY - event.currentTarget.getBoundingClientRect().top < 14) revealTools()
}
function compareBlock(offset) {
  const index = model.value.blocks.findIndex(b=>b.offset===offset)
  if (index>=0) reference.value = index
}
function compareCurrent() {
  const node = readingBlock(previewRef.value)
  if (node) compareBlock(Number(node.dataset.offset))
}
function swapReference(line) {
  const here = readingTarget(previewRef.value)
  if (!here) return
  const index = model.value.blocks.findLastIndex(b=>b.offset<=here.start)
  if (index<0) return
  reference.value=index
  jumpFromReading(line)
}
function closeReference() {
  reference.value=null
  previewRef.value?.focus({preventScroll:true})
}
function dismissReadingTool() {
  if (mermaidViewer.open || showPreviewSettings.value || showExportMenu.value || showMore.value) return false
  if (outlineDismiss.value?.offsetWidth) showOutline.value=false
  else if (showFind.value) hideFind()
  else if (reference.value!=null) closeReference()
  else if (toolsHidden.value) revealTools()
  else return false
  return true
}
const slices = shallowRef(null)
watch([source,()=>props.isPreviewMode,()=>props.isFullscreenPreview],()=>{
  reference.value=null
  slices.value=null
  landing=lastClicked=null
})
function openSlices(query, anchor) {
  if (!query || source.value!==props.content || !previewRef.value) return
  if (previewPostRenderFrame) {
    cancelAnimationFrame(previewPostRenderFrame)
    previewPostRenderFrame=null
    runPreviewPostRender()
  }
  const reuse = previewSearch && previewSearchActiveQuery.value===query.toLowerCase()
  const result = reuse ? previewSearch : searchPreview(previewRef.value, query)
  const matches = new Set(Array.from(result.blocks.keys(), node=>Number(node.dataset.offset)))
  if (!matches.size) {
    needle.value = query
    if (!reuse) {
      clearPreviewSearchHighlight()
      previewSearch = result
      previewMatchCount.value = 0
    }
    previewSearchActiveQuery.value = query.toLowerCase()
    find(false)
    return
  }
  const current = anchor || (reuse && previewSearchTarget?.closest('[data-source-line]'))
  slices.value = { query, count:result.count, matches, anchor:current ? Number(current.dataset.offset) : null }
}

function find(prefill = true) {
  if (prefill) {
    const input = getVisibleEditorEl()
    const selected = window.getSelection()
    const text = input && document.activeElement === input
      ? input.value.slice(input.selectionStart,input.selectionEnd)
      : previewRef.value?.contains(selected?.anchorNode) ? selected.toString() : ''
    if (text.trim() && text.length <= 512 && !text.includes('\n')) needle.value = text.trim()
  }
  clearTimeout(previewHighlightTimer)
  showFind.value = true
  nextTick(() => {
    findInput.value?.focus()
    findInput.value?.select()
  })
}

function hideFind() {
  showFind.value = false
  clearPreviewSearchHighlight()
  const target = props.isFullscreenPreview ? previewRef.value : getVisibleEditorEl()
  target?.focus({ preventScroll: true })
}

function updateCursor(e) {
  if (e.target.tagName !== 'TEXTAREA') return
  const index = linesFor(e.target.value)
  const offset = e.target.selectionStart
  const line = lineOf(index, offset)
  cursor.value = '行 ' + (line + 1) + '，列 ' + (offset - index[line] + 1)
}

function findNext(direction) {
  if (!needle.value) return
  if (sourceOnly.value) return findInSource(direction, true)
  if (props.isPreviewMode) repeatPreviewSearch(direction, needle.value)
  if (!props.isFullscreenPreview) findInSource(direction)
}

async function findInSource(direction, reveal = false) {
  if (reveal && props.isFullscreenPreview) {
    toggleSplitMode()
    await nextTick()
  }
  const el = getVisibleEditorEl()
  if (!el) return
  const content = el.value.toLowerCase()
  const term = needle.value.toLowerCase()
  let i =
    direction > 0
      ? content.indexOf(term, el.selectionEnd)
      : el.selectionStart
        ? content.lastIndexOf(term, el.selectionStart - 1)
        : -1
  if (i < 0) i = direction > 0 ? content.indexOf(term) : content.lastIndexOf(term)
  if (i < 0) return
  if (reveal) el.focus({ preventScroll: true })
  el.setSelectionRange(i, i + term.length)
  scroll.reveal(el, i)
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

let images
function releaseImages() {
  images?.dispose()
  images = null
}
function loadImages() {
  const entry = props.currentFile.entry
  if (!entry) return
  images ??= previewImages(previewRef.value,entry,updateActiveHeadingFromScroll)
  images.refresh()
}
onUnmounted(releaseImages)
watch(
  () => [props.currentFile.id, props.currentFile.entry, props.isPreviewMode],
  () => {
    closeMermaidViewer()
    releaseImages()
    previewRef.value?.querySelectorAll('img[data-local]').forEach(img => img.removeAttribute('src'))
  }
)
watch(
  () => props.currentFile.id,
  () => {
    cursor.value = ''
    showFind.value = false
    chartEdit.value = null
  }
)

function toggleTask(event) {
  const box = event.target
  const local = taskOffset(box)
  if (local == null || props.currentFile.guide) return
  let block = box
  while (block.parentElement !== previewRef.value) block = block.parentElement
  const offset = Number(block.dataset.offset) + local
  if (source.value !== props.content || !/^\[[ xX]\]$/.test(props.content.slice(offset-1, offset+2))) {
    box.checked = !box.checked
    return
  }
  const next = props.content.slice(0,offset) + (box.checked ? 'x' : ' ') + props.content.slice(offset+1)
  previewRef.value.focus({ preventScroll: true })
  applyParagraph(next)
  // Commit the checked revision before an immediate undo can reuse the old list.
  updatePreview(previewRef.value, model.value, true)
}

function markAtPointer(event) {
  const root = previewRef.value
  if (event.target.closest('a,button,input,textarea,select')) return
  const node = event.target.closest('[data-offset]') || scroll.blockAtHeight(event.clientY)
  if (!node || node.parentElement!==root) return
  const rect = node.getBoundingClientRect()
  if (event.clientY<rect.top || event.clientY>rect.bottom) return
  event.preventDefault()
  event.stopPropagation()
  lastClicked = node
  readingMarks.toggle(node)
}
function jumpMark(direction) {
  // Include collapsed passages just below the top of the viewport. The usual
  // editing anchor (a quarter of the way down) would skip over them.
  const first = scroll.blockAtHeight(previewRef.value.getBoundingClientRect().top)
  const node = readingMarks.step(direction, first)
  if (!node) return
  revealSection(node)
  mapNavigate(node)
}

watch(previewRef, (root, _, cleanup) => {
  if (root) cleanup(observeTables(root))
})
const inspectedTable = shallowRef(null), tableDialog = ref(null)
async function previewClick(event) {
  lastClicked = event.target.closest('[data-offset]')
  const action = event.target.closest('button[data-table-action]')?.dataset.tableAction
  if (action && lastClicked?.classList.contains('preview-table')) {
    if (action === 'wide') {
      const wide=lastClicked.classList.toggle('temporary-wide')
      const button=event.target.closest('button')
      button.setAttribute('aria-pressed',String(wide))
      button.dataset.label=wide?'还原':'铺开'
      button.setAttribute('aria-label',wide?'恢复表宽':'临时铺开表格')
      return
    }
    if (action === 'pin') {
      const pinned = lastClicked.classList.toggle('pinned')
      event.target.closest('button').setAttribute('aria-pressed', String(pinned))
      return
    }
    if (action === 'copy') {
      try {
        await navigator.clipboard.writeText(toTSV(lastClicked.querySelector('table')))
        copied(event.target.closest('button'))
      } catch { notify('复制表格失败，请检查剪贴板权限。', 'warning') }
      return
    }
    const block = model.value.blocks.find(b=>b.offset===Number(lastClicked.dataset.offset))
    if (block?.token.type!=='table') return
    inspectedTable.value = {block, table:lastClicked.querySelector('table')}
    await nextTick()
    tableDialog.value?.showModal()
    if (action === 'filter') tableDialog.value?.querySelector('input[type=search]')?.focus()
    return
  }
  const fold = event.target.closest('.heading-fold')
  if (fold) return toggleSection(fold)
  if (event.target.closest('[data-code-action="fold"]')) clearPreviewSearchHighlight()
  if (codeReader.click(event)) return
  const img = event.target.closest('img[src]')
  if (img && !img.closest('a,.mermaid-chart')) return openMedia(img)
  const link = event.target.closest('a')
  if (!link) return
  event.preventDefault()
  const href = linkTarget(link)
  if (href.startsWith('#')) {
    let anchor
    try {
      anchor = decodeURIComponent(href.slice(1))
    } catch {
      return
    }
    const heading = resolveHeading(outlineHeadings.value, anchor)
    if (heading) handleScrollToHeading({ heading })
    else notify('未找到章节', 'warning')
  } else if (/^https?:\/\//i.test(href)) {
    try {
      await fs.openWebUrl(href)
    } catch (error) {
      const reason = fs.desktop && typeof error === 'string'
        ? (/open_web_url.*not found/i.test(error) ? '请退出旧版 MDViewer 并重新打开' : error)
        : '无法打开浏览器'
      try {
        await navigator.clipboard.writeText(href)
        notify(reason + '，网页链接已复制。', 'warning')
      } catch {
        notify(reason + '，也无法复制链接。', 'error')
      }
    }
  } else if (!link.dataset.wiki && localImageLink(href)) await openLinkedImage(link, href)
  else if (href) emit('openLink', href, !!link.dataset.wiki)
}

function copied(button){
  if(!button)return
  clearTimeout(button.feedbackTimer)
  button.dataset.copied=''
  button.feedbackTimer=setTimeout(()=>delete button.dataset.copied,1400)
}
function flashBlock(node) {
  if (reduceMotion.matches) return
  node.animate([{backgroundColor:'var(--brand-soft)'}, {backgroundColor:'transparent'}], {duration:850})
}

function mapNavigate(node, ratio) {
  const el = previewRef.value
  if (!el) return
  emit('checkpoint')
  handlePreviewWheel()
  el.scrollTop = node ? getPreviewTargetScrollTop(el, node) : ratio * (el.scrollHeight - el.clientHeight)
  landing = node ? {block:node, top:el.scrollTop} : null
  lastClicked = null
  if (node) {
    focusReader.aim(node)
    flashBlock(node)
  }
}

function handleScrollToHeading({ heading }) {
  emit('checkpoint')
  if (outlineDismiss.value?.offsetWidth) showOutline.value=false
  if (!getPreviewEl()) return scrollToLine(heading.line)
  const h = headingNodes.find(node => node.dataset.outlineId === heading.id)
  if (h) {
    revealSection(h, true)
    h.scrollIntoView({ block: 'start' })
    focusReader.aim(h)
    flashBlock(h)
    activeHeadingId.value = heading.id
  }
}

function getVisibleEditorEl() {
  if (props.isPreviewMode && !props.isFullscreenPreview) {
    return splitEditorRef.value
  }

  return editorRef.value || splitEditorRef.value
}

function scrollToLine(lineIndex = 0, column = 0, query = '') {
  nextTick(() => {
    const editor = getVisibleEditorEl()
    if (!editor) return

    const lines = linesFor(props.content)
    const targetLine = Math.max(0, Math.min(Number(lineIndex) || 0, lines.length - 1))
    const limit = (lines[targetLine + 1] ?? props.content.length+1) - 1
    const start = Math.min(lines[targetLine] + column, limit)
    editor.focus({ preventScroll: true })
    editor.setSelectionRange(start, start + query.length)
    scroll.reveal(editor, start)
    updateCursor({ target: editor })
  })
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
}

// Compute from elapsed time, not the last (pixel-rounded) scrollTop.
// Otherwise the final fraction of a pixel can keep requesting frames forever.
function setPreviewScrollTop(preview, targetTop, duration = 180, focusNode = null) {
  cancelPreviewScrollAnimation()
  const from = preview.scrollTop
  const target = getClampedPreviewScrollTop(preview, targetTop)
  // A search, slice or map jump can land above the regular reading anchor.
  // Keep its block through highlight removal until the reader moves on.
  const block = focusNode?.closest('[data-offset]')
  landing = block ? {block,top:target} : null
  if (block) lastClicked=null
  const distance = target - from
  if (reduceMotion.matches || Math.abs(distance) < 1 || Math.abs(distance) > preview.clientHeight * 3) {
    preview.scrollTop = target
    if (focusNode) focusReader.aim(focusNode)
    refreshPreviewScrollState()
    return
  }

  previewScrollAnimationTarget = target
  if (focusNode) focusReader.aim(focusNode)
  const start = performance.now()
  function tick(now) {
    const t = Math.max(0, Math.min(1, (now - start) / duration))
    preview.scrollTop = from + distance * (1 - (1 - t) ** 3)
    if (focusNode) focusReader.aim(focusNode)
    if (t < 1) previewScrollAnimationFrame = requestAnimationFrame(tick)
    else cancelPreviewScrollAnimation()
  }
  previewScrollAnimationFrame = requestAnimationFrame(tick)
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
  return Number.isFinite(previewScrollAnimationTarget) ? previewScrollAnimationTarget : preview.scrollTop
}

function scrollPreviewBy(delta, duration = 120) {
  const preview = getPreviewEl()
  if (!preview) return false

  setPreviewScrollTop(preview, getPreviewScrollBase(preview) + delta, duration)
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
  const delta =
    previewHoldScrollDirection * lineStep * PREVIEW_HOLD_SCROLL_LINES_PER_SECOND * (elapsed / 1000)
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

  const targetTop = edge === 'bottom' ? preview.scrollHeight - preview.clientHeight : 0
  setPreviewScrollTop(preview, targetTop, duration)
  return true
}

function getPreviewHeadingNodes(preview) {
  if (headingNodes.length) return visibleHeadings

  return Array.from(preview.querySelectorAll('h1, h2, h3, h4, h5, h6')).filter(h=>!h.closest('[data-section-hidden]'))
}

function scrollPreviewToSiblingHeading(direction = 1) {
  const preview = getPreviewEl()
  if (!preview) return false

  const headings = getPreviewHeadingNodes(preview)
  if (headings.length === 0) return false

  const anchorTop = preview.scrollTop + preview.clientHeight * 0.18
  const target =
    direction > 0
      ? headings.find(node => node.offsetTop > anchorTop + 4)
      : [...headings].reverse().find(node => node.offsetTop < anchorTop - 4)

  if (!target) {
    return scrollPreviewToEdge(direction > 0 ? 'bottom' : 'top', 240)
  }

  setPreviewScrollTop(preview, getPreviewTargetScrollTop(preview, target), 220, target)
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
  if (!event.shiftKey && !mermaidViewer.open && ['m','[',']'].includes(rawKey)) {
    if (!event.repeat) {
      if (rawKey==='m') readingMarks.toggle(readingBlock(preview))
      else jumpMark(rawKey===']' ? 1 : -1)
    }
    return true
  }
  if (!event.shiftKey && /^[1-5]$/.test(rawKey) && !mermaidViewer.open) {
    if (!event.repeat) openPeek(rawKey)
    return true
  }
  if (rawKey === 'F2' && paragraph.value && !mermaidViewer.open) {
    paragraph.value.startAtSelection()
    return true
  }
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

  if (props.readingFocus && !isShift && (key === 'j' || key === 'k')) {
    return focusReader.step(key === 'j' ? 1 : -1)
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

function clearPreviewSearchHighlight(resetCursor = true) {
  clearTimeout(previewHighlightTimer)
  previewSearchTarget?.classList.remove('preview-search-target')
  previewSearchTarget = null
  previewSearch?.dispose()
  previewSearch = null
  activeMatch.value=null
  matchBlocks.value = null
  previewMatchCount.value = null
  if (resetCursor) {
    previewSearchActiveIndex.value = -1
    previewSearchActiveQuery.value = ''
  }
}

function markPreviewText(root, query) {
  previewSearch = searchPreview(root, query)
  matchBlocks.value = previewSearch.blocks
  previewMatchCount.value = previewSearch.count
}

function getPreviewSearchTargetNode(mark) {
  return mark?.closest?.('td, th, tr, h1, h2, h3, h4, h5, h6, p, li, blockquote, pre, table') || mark
}

function setActivePreviewSearchMark(preview, index) {
  if (!previewSearch?.count) return false
  const activeIndex = (index + previewSearch.count) % previewSearch.count
  const { target, range } = previewSearch.select(activeIndex)
  revealSection(target)
  previewSearchTarget?.classList.remove('preview-search-target')
  const targetNode = getPreviewSearchTargetNode(target)
  if (targetNode.matches('td,th')) revealTableCell(targetNode, range)
  previewSearchTarget = targetNode
  targetNode.classList.add('preview-search-target')
  setPreviewScrollTop(preview, getPreviewTargetScrollTop(preview, range || target), 180, target)
  activeMatch.value=target.closest('[data-source-line]')
  previewSearchActiveIndex.value = activeIndex
  return true
}

function armPreviewHighlightCleanup() {
  clearTimeout(previewHighlightTimer)
  // Keep an open find session intact. A transient jump can fade without losing its place.
  if (!showFind.value) previewHighlightTimer = setTimeout(() => clearPreviewSearchHighlight(false), 6000)
}

function highlightPreviewSearchTarget(preview, targetNode, searchQuery, occurrence = 0) {
  clearPreviewSearchHighlight()
  if (!targetNode) return
  const term = String(searchQuery)
  markPreviewText(preview, term)
  const block = targetNode.closest('[data-source-line]') || targetNode
  const first = previewSearch.blocks.get(block)
  previewSearchActiveQuery.value = term.toLowerCase()
  if (first != null) {
    let limit = previewSearch.count
    for (const next of previewSearch.blocks.values()) {
      if (next > first) { limit = next; break }
    }
    setActivePreviewSearchMark(preview, first + occurrence < limit ? first + occurrence : first)
  } else {
    previewSearchTarget = targetNode
    targetNode.classList.add('preview-search-target')
  }
  armPreviewHighlightCleanup()
}

function repeatPreviewSearch(direction = 1, searchQuery = '') {
  const preview = getPreviewEl()
  if (!preview || !searchQuery) return false
  const query = searchQuery.toLowerCase()
  if (previewSearchActiveQuery.value !== query) clearPreviewSearchHighlight()
  if (previewMatchCount.value === null) {
    previewSearchActiveQuery.value = query
    markPreviewText(preview, searchQuery)
  }
  const current = previewSearchActiveIndex.value
  const next = current < 0 ? (direction > 0 ? 0 : -1) : current + direction
  const handled = setActivePreviewSearchMark(preview, next)
  armPreviewHighlightCleanup()
  return handled
}

function scrollPreviewToLine(lineIndex = 0, searchQuery = '', column = 0) {
  nextTick(() => {
    requestAnimationFrame(() => {
      const preview = getPreviewEl()
      if (!preview) return

      const lastLineIndex = Math.max(0, fileStats.value.lines - 1)
      const targetLine = Math.max(0, Math.min(Number(lineIndex) || 0, lastLineIndex))
      if (!preview.children.length) runPreviewPostRender()
      const block = scroll.blockAtLine(targetLine)
      const targetNode = block?.querySelector('[data-outline-id]') || block
      if (targetNode) {
        revealSection(targetNode, true)
        setPreviewScrollTop(preview, getPreviewTargetScrollTop(preview, targetNode), 180, targetNode)
        if (searchQuery) {
          const lines = linesFor(source.value)
          const preceding = source.value.slice(Number(block.dataset.offset), lines[targetLine] + column)
          const occurrence = preceding.toLowerCase().split(searchQuery.toLowerCase()).length - 1
          highlightPreviewSearchTarget(preview, targetNode, searchQuery, occurrence)
        } else flashBlock(targetNode)
      } else {
        const ratio = lastLineIndex > 0 ? targetLine / lastLineIndex : 0
        setPreviewScrollTop(preview, ratio * Math.max(0, preview.scrollHeight - preview.clientHeight))
        clearPreviewSearchHighlight()
      }

      requestAnimationFrame(() => {
        updateActiveHeadingFromScroll()
      })
    })
  })
}

function handleExport(format) {
  exportButton.value?.focus()
  showExportMenu.value = false
  const fileName = props.currentFile?.name || 'document.md'
  const htmlTitle = fileName

  switch (format) {
    case 'md':
      exportAsMarkdown(props.content, fileName)
      break
    case 'html':
      exportAsHTML(props.content, fileName, buildExportOptions({ title: htmlTitle })).catch(e =>
        notify(e.message, 'error')
      )
      break
    case 'txt':
      exportAsPlainText(props.content, fileName)
      break
    case 'richtext':
      copyAsRichText(props.content)
        .then(() => {
          notify('已复制富文本到剪贴板', 'success')
        })
        .catch(() => {
          notify('复制富文本失败，请检查剪贴板权限。', 'error')
        })
      break
  }
}

watch(
  () => props.isPreviewMode,
  isPreviewMode => {
    if (!isPreviewMode) {
      resetPreviewGSequence()
      stopPreviewHoldScroll()
      cancelPreviewScrollAnimation()
    }
  }
)

function dismissPopovers(e) {
  if (!e.target.closest('.reading-tools,.more-button')) showMore.value=false
  if (!e.target.closest('.export-wrapper')) showExportMenu.value = false
  if (!e.target.closest('.preview-settings, .preview-settings-btn')) showPreviewSettings.value = false
}

onMounted(() => {
  window.addEventListener('blur', stopPreviewHoldScroll)

  document.addEventListener('click', dismissPopovers)
})

onUnmounted(() => {
  resetPreviewGSequence()
  stopPreviewHoldScroll()
  cancelPreviewScrollAnimation()
  window.removeEventListener('blur', stopPreviewHoldScroll)
  document.removeEventListener('click', dismissPopovers)
})

function restoreVisit() {
  restored = false
  restorePosition()
  updateActiveHeadingFromScroll()
}
defineExpose({
  showOutline,
  restoreSelection,
  dismissReadingTool,
  pendingParagraph: () => !!paragraph.value?.dirty,
  insertDiagram,
  savePosition,
  restoreVisit,
  editorRef,
  splitEditorRef,
  toggleOutline,
  scrollToLine,
  find,
  scrollPreviewToLine,
  repeatPreviewSearch,
  handlePreviewVimKey,
  handlePreviewVimKeyUp
})
</script>

<style scoped>
.slice-button {color:var(--reading-accent);background:var(--reading-tint);padding:5px 9px;border-radius:6px}
.find-strip {flex-wrap:wrap}
.map-switch {padding:3px;display:flex;align-items:center}
.desk-action {display:flex;align-items:center;gap:4px}
.document-status {overflow-x:auto}
.document-status .desk-action[aria-pressed=true] {text-decoration:underline}
.map-switch[aria-pressed=false] {color:var(--text-muted);opacity:.7}
.preview-wrapper:has(.content-map) .preview-content {padding-right:max(30px, var(--page-gutter))}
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

.zen-exit-floating-btn.zen-focus { right:8.6rem; width:2.5rem; padding:0 }
.zen-focus[aria-pressed=true] { color:var(--reading-accent); border-color:var(--reading-accent) }
@media(max-width:640px) { .zen-exit-floating-btn.zen-focus {right:3.75rem} }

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
  container: reader / inline-size;
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.outline-dismiss {display:none}
@container reader (max-width:630px) {
  .outline-dismiss {display:block;position:absolute;inset:0;z-index:11;background:var(--backdrop)}
  .doc-outline {position:absolute;right:0;inset-block:0;z-index:12;box-shadow:var(--overlay-shadow)}
}

.editor-area {
  container:editor / inline-size;
  position:relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.tools-hidden .top-bar {
  margin-bottom:calc(-1 * var(--bar-height));transform:translateY(-100%);
  visibility:hidden
}
.tools-hidden .preview-content {
  --bar-extra:var(--bar-height);
}
.toolbar-grip {
  position:absolute;z-index:9;top:2px;left:50%;transform:translateX(-50%);
  background:var(--menu-bg);color:var(--text-secondary);border:1px solid var(--border-color);
  display:grid;place-items:center;width:40px;height:18px;border-radius:0 0 9px 9px
}
@media (pointer:coarse) {
  .toolbar-grip {height:32px;width:50px}
}
@media (prefers-reduced-motion:no-preference) {
  .editor-area:not(.tools-hidden) .top-bar {animation:bar-enter .13s ease-out}
  @keyframes bar-enter {from {transform:translateY(-8px);opacity:.65}}
}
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

.toolbar-popover {display:flex}
.view-modes {
  display:flex;align-items:center;gap:2px;margin-left:6px;padding:3px;
  border-radius:8px;background:var(--hover-bg-strong)
}
.view-modes button {
  display:flex;align-items:center;justify-content:center;gap:6px;height:27px;padding-inline:10px;
  border-radius:6px;white-space:nowrap;color:var(--text-secondary);font:500 13px/1.4 var(--font-family-ui);
  transition:background-color .14s,color .14s
}
.view-modes svg {width:16px;height:16px;stroke-width:1.8}
.view-modes button:hover {color:var(--text-primary);background:var(--hover-bg)}
.view-modes button[aria-pressed=true] {
  background:var(--editor-bg);color:var(--reading-accent);font-weight:600;box-shadow:0 1px 3px var(--shadow-ink)
}
@container editor (max-width:950px) {
  .view-modes svg {display:none}
}
@container editor (max-width:600px) {
  .view-modes {padding:2px;margin-left:3px}
  .view-modes button {padding-inline:7px}
}
@container editor (max-width:455px) {
  .view-modes {padding:0;gap:0;margin:0;background:none}
  .view-modes button {padding:0;width:30px;height:32px}
  .view-modes svg {display:block}
  .view-modes span,.view-modes[data-mode=edit] .mode-edit,.view-modes:not([data-mode=edit]) .mode-read {display:none}
  .view-modes button[aria-pressed=true] {background:var(--reading-tint);box-shadow:none}
}
.top-bar .split-in-menu {display:none}
@media (pointer:coarse) {
  .view-modes button {min-width:44px;min-height:44px}
  @container editor (max-width:363px) {
    .top-bar .split-action,.top-bar .view-modes .split-action {display:none}
    .top-bar .split-in-menu {display:flex}
  }
}
.more-button,.preview-settings-btn {
  display:flex;align-items:center;justify-content:center;gap:6px;height:33px;padding-inline:9px;
  color:var(--text-secondary);font:500 13px/1.4 var(--font-family-ui);border-radius:7px;
  white-space:nowrap;transition:color .14s,background .14s
}
.more-button svg {width:17px;height:17px;stroke-width:1.8}
.more-button .down {width:13px}
.preview-settings-btn b {font:600 16px/1 Georgia,serif}
.toolbar-popover button:hover {background:var(--hover-bg);color:var(--text-primary)}
.toolbar-popover button.active {color:var(--reading-accent);background:var(--reading-tint)}
@container editor (max-width:780px) {
  .preview-container.with-source { flex-direction:column }
  .with-source .split-editor-wrapper { width:100% !important; height:42%; border-bottom:2px solid var(--border-color-strong) }
  .with-source .preview-wrapper { width:100% !important }
  .with-source .resize-handle { display:none }
  .top-bar .focus-toggle,.preview-settings-btn span,.more-button .down {display:none}
}
@container editor (max-width:600px) {
  .more-button span {display:none}
  .more-button,.preview-settings-btn {padding-inline:6px;min-width:30px}
}
@container editor (max-width:540px) {
  .top-bar .section-path,.top-bar .filename {display:none}
  .top-bar .top-bar-right .preview-btn {padding:7px;margin:0}
  .top-bar .top-bar-right .preview-btn span {display:none}
}
@container editor (max-width:420px) {
  .top-bar .top-bar-right {gap:0}
  .top-bar .icon-btn {width:29px}
  .find-strip {gap:6px;padding:6px}
  .find-strip input {flex:1;width:70px}
}
@container editor (max-width:340px) {
  .top-bar .top-bar-right {flex-shrink:1;flex-wrap:wrap;justify-content:flex-end}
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

.icon-btn svg, .preview-btn svg, .export-item svg {
  stroke-width: 1.8;
}

.icon-btn svg {
  width: 1.1rem;
  height: 1.1rem;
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
  width:100%;white-space:nowrap;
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

.export-item:focus-visible,.export-item:hover {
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
  container-type:inline-size;
  flex: 1;
  display: flex;
  min-height: 0;
  position: relative;
  overflow: hidden;
}

.editor-wrapper {
  min-width:0;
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

/* 直接替换旧视图，避免切换时等待退场。 */
.crossfade-enter-active {
  transition: opacity .14s ease-out;
}
.crossfade-leave-active {display:none}

.crossfade-enter-from {
  opacity: .5;
}

.preview-container {
  min-width:0;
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
  container-type: inline-size;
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
  --preview-inset: calc(var(--base-inset, 2rem) + var(--bar-extra, 0px));
  --page-gutter: calc((100% - var(--reading-width)) / 2);
  padding: var(--preview-inset) max(24px, var(--page-gutter)) 6rem;
}
.smart-measure {
  --page-gutter: max(32px, (100% - var(--reading-width) - 12em) / 2);
}

.preview-content::highlight(mdv-results) {background-color:var(--match);color:var(--text-primary)}
.preview-content::highlight(mdv-current) {background-color:var(--match-current);color:var(--text-primary)}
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
  padding: 0;
  border-radius: 0.22rem;
  background: var(--match);
  color: var(--text-primary);
  box-shadow: 0 0 0 1px var(--warning-border);
}

:deep(mark.preview-search-mark.preview-search-current) {
  background: var(--match-current);
  box-shadow: 0 0 0 2px var(--warning);
}

.editor-container.zen-mode .preview-content {
  max-width: 100%;
  width: 100%;
  margin: 0 auto;
  --base-inset: calc(var(--body-size) * 2);
  padding: var(--preview-inset) 15% 6em;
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

:deep(.mermaid-viewer-host img), :deep(.mermaid-viewer-host svg) {
  display: block;
  flex-shrink: 0;
  filter: drop-shadow(0 16px 36px var(--shadow-ink));
}

.media-map {
  position:absolute; bottom:20px; right:20px; padding:0; overflow:hidden;
  cursor:crosshair; border:1px solid #8888; background:var(--bg-primary,#fafafa);
  border-radius:6px; z-index:2; box-shadow:0 2px 10px #0002;
}
@media(max-width:700px){ .media-map { bottom:85px } }
.media-map img { display:block; max-width:min(18vw,170px); max-height:120px }
.media-map span { position:absolute; box-sizing:border-box; border:2px solid #397dee; background:#397dee22; box-shadow:0 0 0 200px #0c112946 }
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
