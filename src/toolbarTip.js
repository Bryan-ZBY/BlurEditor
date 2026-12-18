// Only opted-in application controls get a tip. Markdown content keeps its own titles.
const delay = 150
const gap = 7
const tip = document.createElement('div')
tip.id = 'toolbar-tip'
tip.setAttribute('role', 'tooltip')
const shortcut = document.createElement('kbd')
let active, timer
let warmUntil = 0

function hide() {
  clearTimeout(timer)
  if (!active) return
  if (active.getAttribute('aria-describedby') === tip.id) active.removeAttribute('aria-describedby')
  active = null
  tip.remove()
  window.removeEventListener('blur', hide)
  window.removeEventListener('resize', hide)
  document.removeEventListener('scroll', hide, true)
  document.removeEventListener('pointerdown', hide, true)
  document.removeEventListener('keydown', hide, true)
}

function show() {
  if (!active?.isConnected || active.disabled) return hide()
  const rect = active.getBoundingClientRect()
  if (!rect.width || !rect.height) return hide()
  tip.textContent = active.getAttribute('aria-description') || active.getAttribute('aria-label')
  const keys = active.getAttribute('aria-keyshortcuts')
  if (keys) {
    shortcut.textContent = keys.replaceAll('Control+', 'Ctrl+').replaceAll('Escape', 'Esc').replaceAll(' ', ' / ')
    tip.append(shortcut)
  }
  document.body.append(tip)
  const { width, height } = tip.getBoundingClientRect()
  const x = rect.left + (rect.width - width) / 2
  const above = rect.bottom + gap + height > window.innerHeight - gap
  tip.style.left = Math.max(gap, Math.min(x, window.innerWidth - width - gap)) + 'px'
  tip.style.top = Math.max(gap, above ? rect.top - gap - height : rect.bottom + gap) + 'px'
  if ((keys || active.hasAttribute('aria-description')) && !active.hasAttribute('aria-describedby'))
    active.setAttribute('aria-describedby', tip.id)
}

function enter({ currentTarget: button, type, pointerType, buttons }) {
  const keyboard = type === 'focus'
  if (pointerType === 'touch' || buttons || (keyboard && !button.matches(':focus-visible'))) return
  if (active === button) return
  hide()
  active = button
  window.addEventListener('blur', hide)
  window.addEventListener('resize', hide)
  document.addEventListener('scroll', hide, true)
  document.addEventListener('pointerdown', hide, true)
  document.addEventListener('keydown', hide, true)
  if (keyboard || performance.now() < warmUntil) show()
  else timer = setTimeout(show, delay)
}

function leave({ currentTarget, type }) {
  if (currentTarget !== active) return
  if (type === 'pointerleave' && tip.isConnected) warmUntil = performance.now() + 300
  hide()
}

export const toolbarTip = {
  mounted(button) {
    button.addEventListener('pointerenter', enter)
    button.addEventListener('pointerleave', leave)
    button.addEventListener('pointercancel', leave)
    button.addEventListener('focus', enter)
    button.addEventListener('blur', leave)
  },
  beforeUnmount(button) {
    if (button === active) hide()
  }
}
