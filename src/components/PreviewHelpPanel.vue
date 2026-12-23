<template>
  <Teleport to="body">
    <Transition name="preview-help">
      <div v-if="visible" class="preview-help-overlay" @click.self="close">
        <section class="preview-help-panel" :class="{ 'is-dark': isDark }" role="dialog" aria-modal="true">
          <header class="preview-help-header">
            <div>
              <p class="preview-help-kicker">预览模式</p>
              <h2>快捷键与常用操作</h2>
            </div>
            <button class="preview-help-close" data-tip="关闭" @click="close">×</button>
          </header>

          <div class="preview-help-body custom-scrollbar">
            <section
              v-for="section in shortcutSections"
              :key="section.title"
              class="preview-help-section"
            >
              <h3>{{ section.title }}</h3>
              <div class="preview-help-list">
                <div v-for="item in section.items" :key="item.label" class="preview-help-row">
                  <div class="preview-help-keys">
                    <kbd v-for="key in item.keys" :key="key">{{ key }}</kbd>
                  </div>
                  <div class="preview-help-copy">
                    <strong>{{ item.label }}</strong>
                  </div>
                </div>
              </div>
            </section>

            <section class="preview-help-section">
              <h3>常用操作</h3>
              <div class="preview-help-ops">
                <div v-for="item in operationTips" :key="item.title" class="preview-help-op">
                  <strong>{{ item.title }}</strong>
                  <span>{{ item.description }}</span>
                </div>
              </div>
            </section>
          </div>

          <footer class="preview-help-footer">
            <span><kbd>Esc</kbd> 关闭</span>
            <span><kbd>?</kbd> 再次按下关闭</span>
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
defineProps({
  visible: { type: Boolean, default: false },
  isDark: { type: Boolean, default: false }
})

const emit = defineEmits(['close'])

const shortcutSections = [
  {
    title: '预览导航',
    items: [
      { keys: ['?'], label: '打开帮助' },
      { keys: ['Alt', 'F10'], label: '选中文字后聚焦浮动工具栏' },
      { keys: ['1–5'], label: '按住看代码、图表、图片、表格或任务，松开返回' },
      { keys: ['Space'], label: '保持快速透视，↑ ↓ 选择，Enter 回到原文' },
      { keys: ['F2'], label: '原地编辑选中或指向的段落、标题' },
      { keys: ['M'], label: '标记或取消标记，也可 Alt 单击段落，点击底栏标记数旁的箭头写备注' },
      { keys: ['[', ']'], label: '上一个、下一个标记，关闭文档时清除' },
      { keys: ['Ctrl', 'Enter'], label: '应用段落修改，Esc 取消' },
      { keys: ['Space'], label: '文件树、最近文件和搜索结果中快速预览' },
      { keys: ['Shift', 'Enter'], label: '命令面板预览所选文档或章节' },
      { keys: ['Space'], label: '向下翻页' },
      { keys: ['Shift', 'Space'], label: '向上翻页' },
      { keys: ['j'], label: '向下滚动，聚焦时读下一段' },
      { keys: ['k'], label: '向上滚动，聚焦时读上一段' },
      { keys: ['d'], label: '向下半屏' },
      { keys: ['u'], label: '向上半屏' },
      { keys: ['g', 'g'], label: '回到顶部' },
      { keys: ['G'], label: '跳到底部' },
      { keys: ['{'], label: '上一个标题' },
      { keys: ['}'], label: '下一个标题' }
    ]
  },
  {
    title: '查找与退出',
    items: [
      { keys: ['/'], label: '打开全局入口' },
      { keys: ['n'], label: '下一个搜索结果' },
      { keys: ['Shift', 'N'], label: '上一个搜索结果' },
      { keys: ['q'], label: '退出预览层级' },
      { keys: ['Esc'], label: '关闭帮助面板' }
    ]
  },
  {
    title: '全局快捷键',
    items: [
      { keys: ['Ctrl/Cmd', 'K'], label: '全局入口' },
      { keys: ['Alt', 'G'], label: '全局入口' },
      { keys: ['Ctrl/Cmd', 'O'], label: '打开磁盘文件' },
      { keys: ['Ctrl/Cmd', 'Shift', 'O'], label: '打开文件夹' },
      { keys: ['Ctrl/Cmd', 'Shift', 'T'], label: '重新打开关闭的磁盘文档' },
      { keys: ['Ctrl/Cmd', 'S'], label: '保存到磁盘' },
      { keys: ['Ctrl/Cmd', 'Shift', 'S'], label: '另存为' },
      { keys: ['Ctrl/Cmd', 'F'], label: '查找当前文档' },
      { keys: ['Ctrl/Cmd', 'Shift', 'F'], label: '搜索磁盘目录' },
      { keys: ['Alt', 'V'], label: '编辑/预览' },
      { keys: ['Alt', 'S'], label: '分栏/全屏' },
      { keys: ['Alt', 'Z'], label: '禅模式' },
      { keys: ['Alt', 'R'], label: '切换聚焦阅读' },
      { keys: ['Ctrl', '滚轮'], label: '调整字号，Ctrl+0 复位' },
      { keys: ['Alt', '滚轮'], label: '按章节缩放，浏览标题、摘要和正文' },
      { keys: ['Alt', '← / →'], label: '返回或前进到引用位置' },
      { keys: ['Ctrl', 'Alt', 'T'], label: '窗口置顶（Windows）' },
      { keys: ['Alt', 'H'], label: '文档大纲' },
      { keys: ['Alt', 'L'], label: '上一个主题' },
      { keys: ['Alt', 'N'], label: '下一个主题' },
      { keys: ['Ctrl/Cmd', 'Z'], label: '撤销' },
      { keys: ['Ctrl/Cmd', 'Y'], label: '恢复' },
      { keys: ['Ctrl/Cmd', 'Shift', 'Z'], label: '恢复' }
    ]
  }
]

const operationTips = [
  {
    title: '右键操作',
    description: '右键点击标题、链接、表格、代码或图片，查看对应操作。段落左侧可直接标记、写备注或固定对读。方向键选择菜单项，Enter 执行，Esc 关闭。'
  },
  {
    title: '跨文档对读',
    description: '将另一个标签拖到正文右半边，或右键选择「在右侧对读」。两份文档独立滚动，右侧只读，点击交换按钮切换主文档。'
  },
  {
    title: '自定义阅读工具',
    description: '在「阅读工具」底部最多固定三个常用操作。宽窗会在工具栏显示它们。文档信息提供统计与本次阅读足迹。'
  },
  {
    title: '内容地图',
    description: '悬停预览。标记密集时移入放大镜，用滚轮逐项查看，点击跳转。Shift + 点击图表、代码等标记可筛选同类内容。Alt+← 返回。'
  },
  {
    title: '阅读视图',
    description: '按 Alt 向下滚动查看摘要和标题，向上展开。也可从底栏进入阅读视图，逐处核对变化并展开上下文。'
  },
  {
    title: '固定到摘录',
    description: '点内容左侧图钉固定到右边。可核对原文变化、更新摘录或撤销。勾选「在本机保留摘录」可跨会话使用。'
  },
  {
    title: '选中文字与原地编辑',
    description: '选中文字后可以复制、摘录、查找或定位源码。单栏阅读时还能直接编辑所在段落或标题。按 Esc 收起工具栏。'
  },
  {
    title: '打开或创建文档',
    description: '打开本地目录后可拖入图片。'
  },
  {
    title: '查找内容',
    description: '输入 # 搜索章节，: 跳行，> 查找命令。'
  },
  {
    title: '聚焦阅读',
    description: '单击选定一段，滚动时自动跟随。用 J / K 逐段阅读，长代码或表格分屏浏览。可叠加禅模式，Esc 退出聚焦。'
  },
  {
    title: '预览样式',
    description: '字体、字号、宽度。'
  },
  {
    title: '大纲跳转',
    description: '大纲或标题跳转。'
  },
  {
    title: '导出内容',
    description: '离线 HTML 包含可读取的本地图片与图表，也可批量导出 SVG。'
  }
]

function close() {
  emit('close')
}
</script>

<style scoped>
.preview-help-overlay {
  position: fixed;
  inset: 0;
  z-index: 1300;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 7vh 1rem 1rem;
  background: var(--backdrop);
}

.preview-help-panel {
  width: min(900px, calc(100vw - 2rem));
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--border-color);
  border-radius: 0.9rem;
  background: var(--menu-bg);
  color: var(--text-primary);
  box-shadow: var(--overlay-shadow);
  backdrop-filter: blur(18px);
}

.preview-help-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 1.1rem 0.85rem;
  border-bottom: 1px solid var(--border-color);
}

.preview-help-kicker {
  margin: 0 0 0.22rem;
  color: var(--brand);
  font-size: 0.72rem;
  font-weight: 700;
}

.preview-help-header h2 {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 750;
}

.preview-help-close {
  width: 2.1rem;
  height: 2.1rem;
  border: 1px solid transparent;
  border-radius: 0.6rem;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  font-size: 1.35rem;
  line-height: 1;
}

.preview-help-close:hover {
  background: var(--hover-bg);
  color: inherit;
}

.preview-help-body {
  overflow: auto;
  padding: 0.9rem 1.1rem 1rem;
}

.preview-help-section + .preview-help-section {
  margin-top: 1rem;
}

.preview-help-section h3 {
  margin: 0 0 0.55rem;
  color: var(--text-muted);
  font-size: 0.76rem;
  font-weight: 750;
}

.preview-help-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.35rem;
}

.preview-help-row,
.preview-help-op {
  min-width: 0;
  border: 1px solid var(--border-color);
  border-radius: 0.65rem;
  background: var(--hover-bg);
}

.preview-help-row {
  display: grid;
  grid-template-columns: minmax(7.5rem, 9.5rem) minmax(0, 1fr);
  gap: 0.55rem;
  padding: 0.52rem 0.6rem;
}

.preview-help-keys {
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 0.25rem;
}

kbd {
  min-width: 1.5rem;
  padding: 0.14rem 0.38rem;
  border: 1px solid var(--border-color);
  border-radius: 0.38rem;
  background: var(--editor-bg);
  color: var(--text-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  font-size: 0.72rem;
  font-weight: 700;
  text-align: center;
}

.preview-help-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.preview-help-copy strong,
.preview-help-op strong {
  font-size: 0.8rem;
  font-weight: 750;
}

.preview-help-op span {
  color: var(--text-muted);
  font-size: 0.72rem;
  line-height: 1.35;
}

.preview-help-ops {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.35rem;
}

.preview-help-op {
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
  padding: 0.58rem 0.65rem;
}

.preview-help-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.9rem;
  padding: 0.75rem 1.1rem;
  border-top: 1px solid var(--border-color);
  color: var(--text-muted);
  font-size: 0.76rem;
}

.preview-help-enter-active,
.preview-help-leave-active {
  transition: opacity 0.16s ease;
}

.preview-help-enter-active .preview-help-panel,
.preview-help-leave-active .preview-help-panel {
  transition: transform 0.16s ease, opacity 0.16s ease;
}

.preview-help-enter-from,
.preview-help-leave-to {
  opacity: 0;
}

.preview-help-enter-from .preview-help-panel,
.preview-help-leave-to .preview-help-panel {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}

@media (max-width: 760px) {
  .preview-help-list,
  .preview-help-ops {
    grid-template-columns: 1fr;
  }

  .preview-help-row {
    grid-template-columns: 1fr;
  }

  .preview-help-footer {
    justify-content: flex-start;
    flex-wrap: wrap;
  }
}
</style>
