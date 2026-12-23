// Also embedded verbatim in the standalone HTML export. Keep all handlers
// inside the factory so the offline page needs neither Vue nor a module loader.
export function createCodeReader() {
  function resetCopy(block) {
    const button = block.querySelector('.copy-btn')
    clearTimeout(button.copyTimer)
    delete button.dataset.state
    const selected = block.hasAttribute('data-anchor-line')
    button.textContent = selected ? '复制选中' : '复制'
    button.dataset.tip = selected ? '复制选中的行 (Ctrl+C)' : '复制全部代码'
  }

  async function copy(block) {
    const code = block.querySelector('pre code')
    const button = block.querySelector('.copy-btn')
    const selected = code.querySelectorAll('.code-selected')
    const text = selected.length ? Array.from(selected, row => row.textContent).join('\n') : code.textContent
    try {
      await navigator.clipboard.writeText(text)
      button.dataset.state = 'copied'
      button.textContent = '已复制'
    } catch {
      button.dataset.state = 'error'
      button.textContent = '复制失败'
    }
    clearTimeout(button.copyTimer)
    button.copyTimer = setTimeout(() => resetCopy(block), 1800)
  }

  // Gutter buttons are created only on demand. Their numbers live in CSS so
  // code.textContent, native text selection and Mermaid always see clean code.
  function numbers(block, enabled) {
    const code = block.querySelector('pre code')
    if (enabled && !code.querySelector('.code-line-number')) {
      const rows = Array.from(code.children)
      block.style.setProperty('--gutter-width', Math.max(6, String(rows.length).length + 4) + 'ch')
      for (let i = 0; i < rows.length; i++) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'code-line-number'
        button.dataset.codeAction = 'line'
        button.dataset.line = i + 1
        button.tabIndex = i ? -1 : 0
        button.setAttribute('aria-label', '选择第 ' + (i + 1) + ' 行')
        button.setAttribute('aria-pressed', 'false')
        button.dataset.tip = '单击选行，按住 Shift 连选，再次单击取消'
        rows[i].prepend(button)
      }
    }
    if (!enabled) select(block, null)
    block.classList.toggle('numbered', enabled)
    block.querySelector('[data-code-action="numbers"]').setAttribute('aria-pressed', String(enabled))
  }

  function setCurrent(block, button) {
    const last = block.querySelector('.code-line-number[tabindex="0"]')
    if (last) last.tabIndex = -1
    button.tabIndex = 0
  }

  function select(block, button, extend = false) {
    const previous = block.querySelectorAll('.code-selected')
    const clear = !button || (!extend && previous.length === 1 && previous[0] === button.parentElement)
    for (const row of previous) {
      row.classList.remove('code-selected')
      row.firstElementChild.setAttribute('aria-pressed', 'false')
    }
    const range = block.querySelector('.code-range')
    if (clear) {
      delete block.dataset.anchorLine
      range.hidden = true
    } else {
      const line = Number(button.dataset.line)
      const anchor = extend && Number(block.dataset.anchorLine) || line
      const start = Math.min(anchor, line), end = Math.max(anchor, line)
      const rows = button.parentElement.parentElement.children
      block.dataset.anchorLine = anchor
      for (let i = start - 1; i < end; i++) {
        rows[i].classList.add('code-selected')
        rows[i].firstElementChild.setAttribute('aria-pressed', 'true')
      }
      const label = '第 ' + (start === end ? start : start + '–' + end) + ' 行'
      range.textContent = label
      range.setAttribute('aria-label', label + '，清除选行')
      range.hidden = false
    }
    block.querySelector('.code-count').hidden = !clear
    resetCopy(block)
  }

  function fold(block) {
    const folded = block.classList.toggle('folded')
    const button = block.querySelector('.code-language')
    button.setAttribute('aria-expanded', String(!folded))
    if (!folded) {
      button.focus({ preventScroll:true })
      return
    }
    select(block, null)
    const code = block.querySelector('pre code')
    if (code.childElementCount > 1 && !block.querySelector('.code-summary')) {
      const summary = document.createElement('button')
      summary.type = 'button'
      summary.className = 'code-summary'
      summary.dataset.codeAction = 'fold'
      summary.dataset.tip = '展开代码'
      summary.textContent = code.textContent.trimStart().split('\n', 1)[0].slice(0, 120) + ' …'
      block.append(summary)
    }
    // The sticky header may have been clicked far below the first line.
    block.scrollIntoView({block:'nearest', inline:'nearest', behavior:'instant'})
  }

  function fullscreen(block) {
    // Leave the preview in place: its scroll anchors, search marks and folded
    // state belong to the document, even if it is updated while the dialog is open.
    const headerRect = block.querySelector('.code-block-header').getBoundingClientRect()
    const visible = document.elementFromPoint(headerRect.left + headerRect.width / 2, headerRect.bottom + 10)
    const row = visible?.closest('.code-row')
    const at = row && block.contains(row) ? Array.prototype.indexOf.call(row.parentElement.children, row) : 0
    const dialog = document.createElement('dialog')
    dialog.className = 'markdown-preview code-reader'
    dialog.setAttribute('aria-label', '全屏代码阅读')
    const view = block.cloneNode(false)
    view.classList.remove('folded', 'mermaid-source')
    view.removeAttribute('data-source-line')
    view.removeAttribute('data-offset')
    const header = block.querySelector('.code-block-header').cloneNode(true)
    const pre = block.querySelector('pre').cloneNode(true)
    view.append(header, pre)
    const label = header.querySelector('.code-language')
    label.disabled = true
    label.removeAttribute('data-tip')
    label.removeAttribute('aria-expanded')
    const close = header.querySelector('.code-expand')
    close.dataset.codeAction = 'close'
    close.dataset.tip = '退出全屏 (Esc)'
    close.setAttribute('aria-label', '退出全屏')
    close.removeAttribute('aria-haspopup')
    pre.tabIndex = 0
    pre.autofocus = true
    numbers(view, true)
    resetCopy(view)
    dialog.append(view)
    dialog.addEventListener('keydown', keydown)
    dialog.addEventListener('click', event => {
      event.stopPropagation()
      click(event)
    })
    dialog.addEventListener('close', () => dialog.remove(), { once:true })
    document.body.append(dialog)
    dialog.showModal()
    const target = pre.querySelector('.code-selected') || (at > 0 && pre.querySelector('code').children[at])
    if (target) target.scrollIntoView({ block:'center', behavior:'instant' })
  }

  function click(event) {
    const button = event.target.closest('button[data-code-action]')
    const block = button?.closest('.code-block-wrapper')
    if (!block?.querySelector('pre code') || !block.querySelector('.code-actions')) return false
    switch (button.dataset.codeAction) {
      case 'fold': fold(block); break
      case 'numbers': numbers(block, !block.classList.contains('numbered')); break
      case 'wrap':
        button.setAttribute('aria-pressed', String(!block.classList.toggle('nowrap')))
        break
      case 'line':
        setCurrent(block, button)
        select(block, button, event.shiftKey)
        break
      case 'clear':
        select(block, null)
        block.querySelector('[data-code-action="numbers"]').focus({ preventScroll:true })
        break
      case 'copy': copy(block); break
      case 'fullscreen': fullscreen(block); break
      case 'close': block.closest('.code-reader')?.close(); break
      default: return false
    }
    return true
  }

  function keydown(event) {
    const block = event.target.closest('.code-block-wrapper')
    if (!block || event.isComposing || event.altKey) return
    const button = event.target.closest('.code-line-number')
    if (event.ctrlKey || event.metaKey) {
      if (event.key.toLowerCase() !== 'c' || !block.dataset.anchorLine || !getSelection().isCollapsed) return
      copy(block)
    } else if (button && ['ArrowUp','ArrowDown','Home','End'].includes(event.key)) {
      const row = button.parentElement
      const next = event.key === 'Home' ? row.parentElement.firstElementChild
        : event.key === 'End' ? row.parentElement.lastElementChild
        : event.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling
      if (next) {
        const target = next.firstElementChild
        setCurrent(block, target)
        target.focus()
        if (event.shiftKey) {
          block.dataset.anchorLine ||= button.dataset.line
          select(block, target, true)
        }
      }
    } else if (button && ['Enter',' '].includes(event.key)) {
      if (!event.repeat) select(block, button, event.shiftKey)
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  return { click, keydown }
}

export const codeReader = createCodeReader()
