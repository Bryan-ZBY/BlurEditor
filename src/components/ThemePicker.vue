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
            class="theme-card" :aria-pressed="item.id === current" :data-tip="item.description"
            @pointerenter="preview=item.id" @focus="preview=item.id" @click="choose(item.id)">
            <span class="sample" :data-theme="item.id" aria-hidden="true">
              <b>Aa</b>
              <span v-if="item.id === 'whitejade' || item.id === 'inkstone'" class="pendant"></span>
              <svg v-else class="sky" viewBox="0 0 38 32" fill="currentColor">
                <template v-if="item.dark">
                  <path d="M23 6a9 9 0 1 0 8 13A10 10 0 0 1 23 6Z"/>
                  <path d="m8 10 1 3 3 1-3 1-1 3-1-3-3-1 3-1Zm22-7 .8 2.2L33 6l-2.2.8L30 9l-.8-2.2L27 6l2.2-.8Z"/>
                </template>
                <circle v-else cx="22" cy="16" r="8.5"/>
              </svg>
              <svg class="hills" viewBox="0 0 144 48" preserveAspectRatio="none" fill="currentColor">
                <path opacity=".18" d="M0 24 13 22 28 15 45 19 59 15 65 16 80 11 95 17 122 8 128 9 144 3V48H0Z"/>
                <path opacity=".3" d="M0 12 19 18 27 17 48 23 68 26 82 22 90 23 110 16 127 20 144 14V48H0Z"/>
                <path opacity=".48" d="M0 38Q32 27 50 31T86 30Q125 17 144 22V48H0Z"/>
                <path class="shore" d="M0 25C21 25 45 41 79 40S113 30 144 32V48H0Z"/>
              </svg>
            </span>
            <span class="caption">
              {{ item.title }}
              <span v-if="item.id === current" class="check"><Check :size="12" :stroke-width="3" /></span>
            </span>
          </button>
        </div>
      </section>
      <article class="type-sample" :data-theme="preview" :style="{fontFamily:fonts[layout.font],fontSize:layout.size+'px',lineHeight:layout.line}">
        <strong>装配更新排查手册</strong>
        <p>核对零件引用，再执行 <code>update()</code>。</p>
        <table><tbody><tr><th>检查项</th><th>预期值</th><th>实际值</th></tr><tr><td>版本</td><td>Rev. 03</td><td>Rev. 02</td></tr></tbody></table>
        <blockquote>先在副本中复现问题。</blockquote>
      </article>
      <footer>
        <span>上一主题 <kbd>Alt</kbd><kbd>L</kbd></span>
        <span>下一主题 <kbd>Alt</kbd><kbd>N</kbd></span>
      </footer>
    </div>
  </dialog>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { Check, Moon, Sun, X } from '@lucide/vue'
import { fonts } from '../composables/useReadingLayout.js'
import { THEME_OPTIONS, adjacentTheme } from '../composables/useTheme.js'

const props = defineProps({ current: { type: String, required: true },layout:Object })
const preview=ref(props.current)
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
.type-sample{margin-top:16px;padding:12px 16px;color:var(--text-primary);background:var(--preview-bg);border:1px solid var(--border-color);border-radius:10px;overflow-wrap:anywhere}
.type-sample strong{color:var(--heading);font-weight:650;font-size:1.14em}
.type-sample code{color:var(--brand);background:var(--brand-soft);padding:2px 5px;border-radius:5px}
.type-sample blockquote{font-size:.9em;border-left:3px solid var(--brand);padding-left:10px;color:var(--text-secondary)}
.type-sample table{margin:8px 0;width:100%;font-size:.8em}
.type-sample :is(td,th){border:1px solid var(--border-color);padding:1px 8px;text-align:left}
.type-sample th{background:var(--side-bg)}
.theme-picker {
  margin: auto;
  width: min(530px, calc(100vw - 28px));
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
.samples { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px }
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
  height: 88px;
  display: block;
  position: relative;
  border: 1px solid var(--border-color);
  border-radius: 9px;
  overflow: hidden;
  color: var(--brand);
  background: var(--editor-bg);
}
.sample b { position: absolute; top: 10%; left: 10%; font: 500 30px/1.1 Georgia, serif; letter-spacing: -.04em; color: var(--heading) }
.sky { position: absolute; top: 8%; right: 6%; width: 32%; height: 37% }
.hills { position: absolute; bottom: 0; left: 0; width: 100%; height: 52% }
.shore { fill: var(--side-bg) }
.sample:has(.pendant) {
  background-image: var(--jade-frame);
  background-position: 30% 70%;
  background-size: 150% auto;
  box-shadow: inset 0 1px 2px var(--jade-rim),inset 0 -1px 2px var(--jade-shade);
}
.pendant ~ .hills { opacity: .38; height: 36% }
.pendant {
  position:absolute; top:26%; right:10%; height:46%; aspect-ratio:1;
  border-radius:50%;
  background:
    radial-gradient(circle at 30% 15%, #fffe 1%,transparent 23%),
    radial-gradient(circle, var(--jade-shade) 14%,var(--jade-rim) 17%,transparent 24%,transparent 55%,var(--jade-shade) 65%,var(--jade-rim) 69%),
    conic-gradient(from -40deg,#fffefa,#d1cbc4,#fffcf3,#ede6dc,#fffefa);
  box-shadow: 0 3px 5px #241e1730, inset 0 1px 1px #fffffff2, inset 0 -1px 1px #6c574660;
}
[data-theme="inkstone"] .pendant {
  background: radial-gradient(circle at 32% 14%,#e0e1ea89,transparent 23%),
    conic-gradient(from -40deg,#62656e,#1e1e27,#62636b,#1b1b24,#62656e);
  box-shadow: 0 3px 5px #090f13ae,inset 0 1px 1px #dad9e8ae,inset 0 -1px 1px #0d0c10;
}
.pendant::before,.pendant::after { content:''; position:absolute; left:50%; transform:translateX(-50%) }
.pendant::before {
  top:-62%; height:66%; width:2px;
  background:linear-gradient(90deg,#946035,#e7bb83);
}
.pendant::after {
  top:37%; width:26%; height:26%; border-radius:50%; background:var(--side-bg);
  box-shadow:inset 0 2px 3px #352e2855,0 1px 1px #fff9,0 -1px 1px #332a2455;
}
footer { margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--border-color); gap: 20px; color: var(--text-muted); font-size: 12px }
footer span { gap: 4px }
kbd { font-size: 11px; line-height: 18px; min-width: 19px; padding: 0 4px; border: 1px solid var(--border-color); border-radius: 4px; background: var(--side-bg); text-align: center }
@media (max-width: 560px) {
  .theme-body { padding: 14px 16px }
  .samples { gap: 4px }
  .sample { height: 65px }
  .sample b { font-size: 23px }
  h3 { margin: 12px 0 7px }
  .caption { margin: 4px 5px 1px }
  footer { display: none }
}
</style>
