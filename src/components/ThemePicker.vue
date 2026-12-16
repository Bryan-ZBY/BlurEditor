<template>
  <dialog ref="dialog" class="theme-picker" aria-labelledby="theme-title"
    @close="emit('close')" @click.self="dialog.close()" @keydown="navigate">
    <div class="theme-body">
      <header>
        <h2 id="theme-title">外观主题</h2>
        <button class="close" type="button" aria-label="关闭主题选择" @click="dialog.close()">
          <X :size="17" />
        </button>
      </header>
      <section v-for="group in groups" :key="group.title" :aria-label="group.title">
        <h3><component :is="group.icon" :size="15" />{{ group.title }}</h3>
        <div class="samples">
          <button v-for="item in group.items" :key="item.id" type="button"
            class="theme-card" :aria-pressed="item.id === current" :title="item.description"
            @click="choose(item.id)">
            <span class="sample" :data-theme="item.id" aria-hidden="true">
              <span class="sidebar">
                <BookOpen :size="14" :stroke-width="2" />
                <i></i><i></i><i></i>
              </span>
              <span class="paper">
                <b>Aa 文</b>
                <i></i><i></i><i></i>
              </span>
            </span>
            <span class="caption">
              {{ item.title }}
              <span v-if="item.id === current" class="check"><Check :size="12" :stroke-width="3" /></span>
            </span>
          </button>
        </div>
      </section>
      <footer>
        <span>上一主题 <kbd>Alt</kbd><kbd>L</kbd></span>
        <span>下一主题 <kbd>Alt</kbd><kbd>N</kbd></span>
      </footer>
    </div>
  </dialog>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { BookOpen, Check, Moon, Sun, X } from '@lucide/vue'
import { THEME_OPTIONS, adjacentTheme } from '../composables/useTheme.js'

const props = defineProps({ current: { type: String, required: true } })
const emit = defineEmits(['select', 'close'])
const dialog = ref(null)
const groups = [
  { title: '深色', icon: Moon, items: THEME_OPTIONS.filter(item => item.dark) },
  { title: '浅色', icon: Sun, items: THEME_OPTIONS.filter(item => !item.dark) }
]

function choose(id) {
  emit('select', id)
  dialog.value.close()
}

function navigate(event) {
  const key = event.key.toLowerCase()
  if (event.altKey && (key === 'l' || key === 'n')) {
    event.preventDefault()
    event.stopPropagation()
    choose(adjacentTheme(props.current, key === 'n' ? 1 : -1))
    return
  }
  if (!key.startsWith('arrow')) return
  const cards = [...dialog.value.querySelectorAll('.theme-card')]
  const index = cards.indexOf(event.target)
  if (index < 0) return
  event.preventDefault()
  const columns = cards.filter(card => card.offsetTop === cards[0].offsetTop).length
  const delta = { arrowleft: -1, arrowright: 1, arrowup: -columns, arrowdown: columns }[key]
  cards[(index + delta + cards.length) % cards.length].focus()
}

onMounted(() => {
  dialog.value.showModal()
  dialog.value.querySelector('[aria-pressed="true"]')?.focus()
})
</script>

<style scoped>
.theme-picker {
  margin: auto;
  width: min(636px, calc(100vw - 28px));
  max-width: none;
  max-height: calc(100dvh - 32px);
  padding: 0;
  overflow-y: auto;
  color: var(--text-primary);
  background: var(--menu-bg);
  border: 1px solid var(--border-color);
  border-radius: 18px;
  box-shadow: var(--overlay-shadow);
}
.theme-picker::backdrop { background: var(--backdrop); backdrop-filter: blur(4px) }
.theme-body { padding: 20px 24px 17px }
header, h3, .caption, footer, footer span { display: flex; align-items: center }
header, .caption { justify-content: space-between }
h2 { font-size: 18px; font-weight: 650 }
.close { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 8px; color: var(--text-secondary) }
.close:hover { color: var(--text-primary); background: var(--hover-bg-strong) }
h3 { margin: 18px 0 10px; gap: 7px; color: var(--text-secondary); font-size: 13px; font-weight: 550 }
.samples { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px }
.theme-card {
  padding: 4px;
  border: 1px solid transparent;
  border-radius: 12px;
  text-align: left;
  transition: border-color .15s, background-color .15s;
}
.theme-card:hover { background: var(--hover-bg); border-color: var(--accent-line) }
.theme-card[aria-pressed="true"] { background: var(--hover-bg); border-color: var(--brand) }
.theme-card:focus-visible { outline: 2px solid var(--brand); outline-offset: 3px }
.caption { margin: 7px 6px 3px; font-size: 13px; font-weight: 550; line-height: 20px }
.check { display: grid; place-items: center; border-radius: 50%; width: 17px; height: 17px; background: var(--brand); color: var(--on-brand) }
.sample {
  height: 82px;
  display: grid;
  grid-template-columns: 27% 1fr;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  overflow: hidden;
  background: var(--editor-bg);
}
.sidebar, .paper { display: flex; flex-direction: column; justify-content: center; gap: 6px }
.sidebar { align-items: center; background: var(--side-bg); border-right: 1px solid var(--border-color); color: var(--brand) }
.sample i { display: block; height: 3px; border-radius: 2px; background: var(--text-muted); opacity: .45 }
.sidebar i { width: 55% }
.sidebar i:first-of-type { background: var(--brand); opacity: 1; height: 5px }
.paper { padding: 0 12%; min-width: 0 }
.paper b { font: 600 19px/1.25 "Segoe UI", "Microsoft YaHei UI", sans-serif; letter-spacing: -.02em; white-space: nowrap; color: var(--heading) }
.paper i:first-of-type { background: var(--brand); opacity: 1; width: 65% }
.paper i:last-child { width: 82% }
footer { margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--border-color); gap: 20px; color: var(--text-muted); font-size: 12px }
footer span { gap: 4px }
kbd { font-size: 11px; line-height: 18px; min-width: 19px; padding: 0 4px; border: 1px solid var(--border-color); border-radius: 4px; background: var(--side-bg); text-align: center }
@media (max-width: 560px) {
  .theme-body { padding: 14px 16px }
  .samples { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px }
  .sample { height: 65px }
  h3 { margin: 12px 0 7px }
  .caption { margin: 4px 5px 1px }
  footer { display: none }
}
</style>
