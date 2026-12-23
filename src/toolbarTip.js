// Shared with the self-contained offline reader. Delegation covers lazily rendered
// Markdown and teleported menus without attaching per-node listeners.
export function installTips() {
  const tip = document.createElement('div')
  tip.id = 'toolbar-tip'
  tip.setAttribute('role','tooltip')
  const selector = '[data-tip],button[aria-label],button[aria-description],[data-code-action],[data-table-action]'
  let active, timer, warmUntil = 0
  const stale = new MutationObserver(() => {
    if (!active?.isConnected || !active.getClientRects().length) hide()
  })
  function hide() {
    clearTimeout(timer)
    stale.disconnect()
    if (active?.getAttribute('aria-describedby')===tip.id) active.removeAttribute('aria-describedby')
    active = null
    tip.remove()
  }
  function show() {
    if (!active?.isConnected || active.disabled || active.closest('[inert]')) return hide()
    const r = active.getBoundingClientRect()
    if (!r.width || !r.height) return hide()
    const label = active.dataset.tip || active.getAttribute('aria-description') || active.getAttribute('aria-label')
    if (!label) return hide()
    tip.textContent = label
    const keys = active.getAttribute('aria-keyshortcuts')
    if (keys) {
      const kbd = document.createElement('kbd')
      kbd.textContent = keys.replaceAll('Control+', 'Ctrl+').replaceAll('Escape','Esc').replaceAll(' ', ' / ')
      tip.append(kbd)
    }
    // A modal dialog is in the browser top layer, above any body z-index.
    const host = active.closest('dialog[open]') || document.body
    host.append(tip)
    tip.style.left = tip.style.top = '0px'
    const box = tip.getBoundingClientRect()
    const x = r.left + (r.width - box.width)/2
    const y = r.bottom+box.height+14>innerHeight ? r.top-7-box.height : r.bottom+7
    tip.style.left = Math.max(7,Math.min(x,innerWidth-box.width-7))-box.left+'px'
    tip.style.top = Math.max(7,Math.min(y,innerHeight-box.height-7))-box.top+'px'
    if ((keys || label!==active.getAttribute('aria-label')) && !active.hasAttribute('aria-describedby'))
      active.setAttribute('aria-describedby',tip.id)
    stale.observe(document.body,{childList:true,subtree:true})
  }
  function enter(e) {
    const target = e.target.closest?.(selector)
    const keyboard = e.type==='focusin'
    if (!target || target===active || e.pointerType==='touch' || e.buttons ||
        (keyboard && !target.matches(':focus-visible')) ||
        target.matches('.heading-fold[aria-expanded=false]') || target.closest('.link-hover,.fold-preview')) return
    hide()
    active = target
    if (keyboard || performance.now()<warmUntil) show()
    else timer = setTimeout(show,150)
  }
  function leave(e) {
    if (!active || active.contains(e.relatedTarget instanceof Node ? e.relatedTarget : null)) return
    if (e.type==='pointerout' && tip.isConnected) warmUntil = performance.now()+300
    hide()
  }
  for (const type of ['pointerover','focusin']) document.addEventListener(type,enter,true)
  for (const type of ['pointerout','focusout']) document.addEventListener(type,leave,true)
  for (const type of ['pointerdown','pointercancel','scroll','keydown','mdv-hide-tip','close','contextmenu'])
    document.addEventListener(type,hide,true)
  for (const type of ['blur','resize']) window.addEventListener(type,hide)
}
export const toolbarTip = { mounted(el) { el.dataset.tip ??= '' } }
