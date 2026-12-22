import { computed, ref, watch } from 'vue'

// Reclaim the toolbar's height above the scrollport, then add that same space
// to its top padding. Content stays at the same screen coordinates and the
// scroll range is unchanged, even during touchpad momentum.
export function useReadingToolbar(root, available) {
  const enabled = ref(localStorage.getItem('mdv-auto-toolbar') === '1')
  const toolbar = ref(null)
  const hidden = ref(false)
  const height = ref(0)
  const active = computed(() => enabled.value && available.value)
  let previous = 0, distance = 0
  function reveal() {
    hidden.value = false
    distance = 0
    previous = root.value?.scrollTop || 0
  }
  watch(enabled, value => localStorage.setItem('mdv-auto-toolbar', value ? '1' : '0'))
  watch([active, root, toolbar], ([canHide, , bar], _, cleanup) => {
    reveal()
    if (!bar || !canHide) return
    const observer = new ResizeObserver(() => { height.value = bar.offsetHeight })
    observer.observe(bar)
    cleanup(() => observer.disconnect())
  }, {flush:'post'})

  function onScroll(el) {
    if (!active.value || !toolbar.value) return
    const top = Math.max(0,el.scrollTop)
    const delta = top - previous
    previous = top
    if (top < 72 || toolbar.value.matches(':focus-visible, :has(:focus-visible)')) return reveal()
    if (!delta) return
    distance = Math.sign(delta) === Math.sign(distance) ? distance + delta : delta
    if (hidden.value && distance < -22) reveal()
    else if (!hidden.value && top > 112 && distance > 84 && height.value) {
      hidden.value = true
      distance = 0
    }
  }
  return {enabled, toolbar, hidden, height, reveal, onScroll}
}
