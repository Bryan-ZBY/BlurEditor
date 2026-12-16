import { ref, computed } from 'vue'

const THEME_KEY = 'editor_theme'

// 顺序与面板中的每组深浅搭配一致。
export const THEME_OPTIONS = [
  { id: 'ink', title: '墨黑', dark: true, description: '近黑底 · 银白' },
  { id: 'paper', title: '素纸', dark: false, description: '纯白底 · 墨字' },
  { id: 'graphite', title: '石墨', dark: true, description: '中性深灰 · 柔白' },
  { id: 'silver', title: '银灰', dark: false, description: '浅灰底 · 铅灰' },
  { id: 'lavender', title: '薰衣草', dark: true, description: '烟灰底 · 淡紫' },
  { id: 'lightgrey', title: '雾白', dark: false, description: '柔白底 · 灰紫' },
  { id: 'ocean', title: '深海', dark: true, description: '冷灰底 · 浅蓝' },
  { id: 'sky', title: '云蓝', dark: false, description: '浅冷灰 · 湖蓝' }
]

const aliases = { dark: 'lavender', light: 'lightgrey', jade: 'paper', pine: 'graphite' }

export function resolveTheme(id) {
  const key = Object.hasOwn(aliases, id) ? aliases[id] : id
  return THEME_OPTIONS.find(item => item.id === key)
}

export function adjacentTheme(current, step) {
  const index = THEME_OPTIONS.findIndex(item => item.id === current)
  const count = THEME_OPTIONS.length
  return THEME_OPTIONS[(index + step + count) % count].id
}

export function useTheme() {
  const active = ref(resolveTheme(localStorage.getItem(THEME_KEY)) ?? THEME_OPTIONS[0])
  const theme = computed(() => active.value.id)
  const isDark = computed(() => active.value.dark)

  function setTheme(id) {
    const item = resolveTheme(id)
    if (!item) return
    active.value = item
    document.documentElement.dataset.theme = item.id
    localStorage.setItem(THEME_KEY, item.id)
  }

  document.documentElement.dataset.theme = theme.value

  return {
    theme,
    isDark,
    isLight: computed(() => !isDark.value),
    toggleTheme: () => setTheme(adjacentTheme(theme.value, 1)),
    toggleThemePrevious: () => setTheme(adjacentTheme(theme.value, -1)),
    setTheme
  }
}
