import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import iconv from 'iconv-lite'
import { THEME_OPTIONS } from '../src/composables/useTheme.js'

test('standalone HTML, safe preview, draft recovery and compact theme', async ({ page }) => {
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(pathToFileURL('dist/index.html').href)
  await expect(page.locator('img.brand-icon')).toBeVisible()
  const favicon = await page.locator('link[rel="icon"]').getAttribute('href')
  const logo = await page.locator('img.brand-icon').getAttribute('src')
  for (const url of [favicon, logo]) expect(url).toMatch(/^data:image\/svg\+xml/)
  // Vite can inline the same SVG as base64 in HTML and a URL-encoded string in Vue.
  const [tab, sidebar] = await page.evaluate(urls => Promise.all(urls.map(async url => {
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 32
    canvas.getContext('2d').drawImage(img, 0, 0, 32, 32)
    return canvas.toDataURL()
  })), [favicon, logo])
  expect(sidebar).toBe(tab)
  await expect(page.locator('.mermaid-chart svg')).toBeVisible()
  await expect(page.locator('.preview-content .copy-btn').first()).toBeVisible()
  expect(await page.evaluate(() => typeof showOpenFilePicker)).toBe('function')
  await page.keyboard.press('Control+n')
  await page.locator('textarea:visible').fill('# 草稿\n<img src="bad" onerror="window.injected=1"><script>window.injected=1</script>')
  await page.keyboard.press('Alt+v')
  await expect(page.locator('.preview-content h1')).toHaveText('草稿')
  await expect(page.locator('.preview-content [onerror],.preview-content script')).toHaveCount(0)
  await page.waitForTimeout(700)
  expect(await page.evaluate(() => window.injected)).toBeUndefined()
  await page.reload()
  await expect(page.locator('.tab-item.active')).toContainText('恢复-')
  await page.keyboard.press('Alt+n')
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setViewportSize({width:375,height:740})
  await expect(page.locator('.file-manager-wrapper')).toBeHidden()
  await page.waitForTimeout(150)
  await expect(page.getByLabel('切换侧栏')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await page.keyboard.press('Alt+s')
  await expect(page.locator('.split-editor-wrapper')).toBeVisible()
  expect((await page.locator('.preview-wrapper').boundingBox()).width).toBeGreaterThan(350)
  await page.screenshot({ path:'test-results/compact.png' })
  expect(errors).toEqual([])
})

test('theme switch updates the workspace, code and rendered diagrams together', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(pathToFileURL('dist/index.html').href)

  const node = page.locator('.mermaid-chart svg .node rect').first()
  const palette = async () => page.evaluate(() => {
    const read = (selector, key = 'backgroundColor') => getComputedStyle(document.querySelector(selector))[key]
    const rgb = css => css.match(/[\d.]+/g).slice(0, 3).map(Number)
    const luminance = css => rgb(css).map(value => value / 255)
      .map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
      .reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], .05)
    const contrast = (selector, surface) => {
      const a = luminance(read(selector, 'color'))
      const b = luminance(read(surface))
      return Math.max(a, b) / Math.min(a, b)
    }
    return {
      surfaces: ['.file-manager-wrapper', '.editor-tabs', '.preview-wrapper', '.top-bar', '.explorer-search'].map(s => rgb(read(s))),
      code: rgb(read('.code-block-wrapper')),
      pre: rgb(read('.code-block-wrapper pre')),
      contrast: [
        contrast('.markdown-preview p', '.preview-wrapper'),
        contrast('.open-doc', '.open-doc'),
        contrast('.hljs-keyword', '.code-block-wrapper'),
        contrast('.code-block-wrapper code', '.code-block-wrapper'),
        contrast('.code-language', '.code-block-wrapper'),
        contrast('.copy-btn', '.code-block-wrapper'),
        contrast('.folder-action', '.folder-action')
      ],
      node: read('.mermaid-chart svg .node rect', 'fill'),
      selected: read('.folder-action'),
      selectionContrast: (() => {
        const selected = getComputedStyle(document.querySelector('.markdown-preview p'), '::selection')
        const fg = luminance(selected.color), bg = luminance(selected.backgroundColor)
        return Math.max(fg,bg) / Math.min(fg,bg)
      })(),
      scheme: getComputedStyle(document.documentElement).colorScheme,
      syntax: read('.hljs-keyword', 'color')
    }
  })

  const snapshots = []
  for (const { id: theme, dark } of [...THEME_OPTIONS, THEME_OPTIONS[0]]) {
    if (snapshots.length) await page.keyboard.press('Alt+n')
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await expect(node).toBeAttached()
    await expect.poll(async () => {
      const colors = await palette()
      return colors.node === colors.selected
    }).toBe(true)
    await expect(page.locator('.mermaid-chart svg')).toHaveCount(1)
    const colors = await palette()
    expect(colors.pre).toEqual(colors.code)
    if (!dark || theme === 'ink') expect(colors.code).toEqual([13, 13, 13])
    else colors.surfaces.push(colors.code)
    if (theme === 'whitejade') {
      expect(colors.surfaces[2]).toEqual([253,252,249])
      // White jade uses ivory, warm silver and champagne, without a green cast.
      const swatches = await page.evaluate(() => {
        const css = getComputedStyle(document.documentElement)
        return ['--brand','--heading','--text-primary','--text-secondary','--border-color',
          '--brand-soft','--jade-glow','--jade-button','--jade-primary','--jade-sheen']
          .flatMap(key => css.getPropertyValue(key).match(/#[\da-f]{6}/ig) || [])
          .map(hex => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)))
      })
      expect(swatches.length).toBeGreaterThan(10)
      for (const [r,g,b] of [...colors.surfaces,...swatches]) {
        expect(r).toBeGreaterThanOrEqual(g)
        expect(g).toBeGreaterThanOrEqual(b)
      }
    }
    if (theme === 'inkstone') expect(colors.surfaces[2]).toEqual([30,32,37])
    for (const [r, g, b] of colors.surfaces) {
      if (theme === 'whitejade' || theme === 'inkstone') {
        // Ivory and ink can have a warmer or cooler cast, but stay low in saturation.
        expect(Math.max(r,g,b) - Math.min(r,g,b)).toBeLessThanOrEqual(12)
      } else {
        expect(r).toBeLessThanOrEqual(g)
        expect(r).toBeLessThanOrEqual(b)
        expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(8)
      }
      expect(b > 128).toBe(!dark)
    }
    expect(colors.selectionContrast).toBeGreaterThanOrEqual(4.5)
    expect(colors.scheme).toBe(dark ? 'dark' : 'light')
    expect(Math.min(...colors.contrast)).toBeGreaterThanOrEqual(4.5)
    snapshots.push(colors)
  }
  expect(snapshots[0].syntax).toEqual(snapshots[1].syntax)
  expect(snapshots[0].syntax).not.toEqual(snapshots[2].syntax)
  expect(snapshots[0]).toEqual(snapshots.at(-1))
  expect(new Set(snapshots.map(entry => entry.selected)).size).toBe(THEME_OPTIONS.length)
  await page.keyboard.press('Alt+l')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'whitejade')
})

test('theme picker, keyboard, saved preference and command search', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(pathToFileURL('dist/index.html').href)
  const html = page.locator('html')
  const open = page.getByRole('button', { name: '外观主题' })
  const picker = page.getByRole('dialog', { name: '外观主题' })
  const cards = picker.locator('.theme-card')
  await open.click()
  await expect(cards).toHaveCount(6)
  await expect(cards.locator('.caption')).toHaveText(['墨黑','石墨','墨玉','素纸','银灰','白玉'])
  await expect(picker.getByRole('button', { pressed: true })).toHaveAccessibleName('墨黑')
  await page.keyboard.press('ArrowDown')
  await expect(picker.getByRole('button', { name: '素纸' })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowUp')
  await expect(picker.getByRole('button', { name: '墨玉' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(picker).toBeHidden()
  await expect(html).toHaveAttribute('data-theme', 'inkstone')
  await page.reload()
  await expect(html).toHaveAttribute('data-theme', 'inkstone')
  await page.setViewportSize({ width: 375, height: 720 })
  await open.click()
  await expect(picker.getByRole('button', { pressed: true })).toHaveAccessibleName('墨玉')
  expect(await picker.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(picker).toBeHidden()
  await expect(html).toHaveAttribute('data-theme', 'inkstone')
  const diagram = page.locator('.mermaid-chart svg .node rect').first()
  await expect(diagram).toBeAttached()
  const inkstone = await diagram.evaluate(el => getComputedStyle(el).fill)
  await open.click()
  const graphite = picker.getByRole('button', { name: '石墨' })
  const sample = await graphite.locator('.sample').evaluate(el => getComputedStyle(el).backgroundColor)
  await graphite.click()
  await expect(html).toHaveAttribute('data-theme', 'graphite')
  await expect(page.locator('.preview-wrapper')).toHaveCSS('background-color', sample)
  await expect(diagram).not.toHaveCSS('fill', inkstone)
  await page.keyboard.press('Control+k')
  await page.locator('.command-search input').fill('素纸')
  await page.keyboard.press('Enter')
  await expect(html).toHaveAttribute('data-theme', 'paper')
  await page.keyboard.press('Control+w')
  await expect(page.locator('.empty-state')).toBeVisible()
  await open.click()
  await picker.getByRole('button', { name: '银灰' }).click()
  await expect(html).toHaveAttribute('data-theme', 'silver')
})

test('legacy theme migration, reading surfaces and 70% zen width', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(pathToFileURL('dist/index.html').href)
  const root = page.locator('html')
  await expect(root).toHaveAttribute('data-theme', 'ink')
  await expect(page.locator('.preview-wrapper')).toHaveCSS('background-color', 'rgb(12, 13, 15)')
  for (const [saved, current] of [
    ['jade', 'paper'], ['pine', 'graphite'], ['dark', 'inkstone'], ['light', 'whitejade'],
    ['lavender', 'inkstone'], ['lightgrey', 'whitejade'], ['ocean', 'inkstone'], ['sky', 'whitejade']
  ]) {
    await page.evaluate(theme => localStorage.setItem('editor_theme', theme), saved)
    await page.reload()
    await expect(root).toHaveAttribute('data-theme', current)
  }
  await expect(page.locator('.markdown-preview blockquote').first()).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await page.setViewportSize({width: 1920, height: 1080})
  const line = page.locator('.preview-content > p').first()
  const normal = (await line.boundingBox()).width
  await page.keyboard.press('Alt+z')
  await expect(page.locator('.editor-container')).toHaveClass(/zen-mode/)
  for (const width of [1920, 1024]) {
    await page.setViewportSize({width, height: 1080})
    const preview = await page.locator('.preview-content').boundingBox()
    const paragraph = await line.boundingBox()
    expect(paragraph.width / preview.width).toBeCloseTo(0.7, 2)
    expect((paragraph.x - preview.x) / preview.width).toBeCloseTo(0.15, 2)
  }
  await page.setViewportSize({width: 1920, height: 1080})
  await page.keyboard.press('Alt+z')
  await expect.poll(async () => (await line.boundingBox()).width).toBeCloseTo(normal, 0)
})

// Use native Chromium file handles in an isolated origin. Only replace the
// operating system picker. Reads, writes and identity checks run in Chromium.
test('manual and automatic saves preserve mixed line endings across revisions', async ({page}) => {
  await page.goto('/')
  await page.locator('.preview-content h1').waitFor()
  await page.evaluate(async () => {
    window.file = await (await navigator.storage.getDirectory()).getFileHandle('混合.md', {create:true})
    const writer = await window.file.createWritable()
    await writer.write('# 混合\r\n正文\n原文\r末尾')
    await writer.close()
    window.showOpenFilePicker = async () => [window.file]
  })
  await page.keyboard.press('Control+o')
  await expect(page.locator('.document-status')).toContainText('混合换行')
  await page.keyboard.press('Alt+v')
  const input = page.locator('textarea:visible')
  const read = () => page.evaluate(async () => (await window.file.getFile()).text())
  await input.fill('# 混合\n正文\n原文\n末行')
  await page.keyboard.press('Control+s')
  await expect.poll(read).toBe('# 混合\r\n正文\n原文\r末行')
  await page.getByRole('switch',{name:'自动保存'}).click()
  await input.fill('# 混合\n新增\n正文\n原文\n末行')
  await expect.poll(read).toBe('# 混合\r\n新增\r\n正文\n原文\r末行')
  await input.fill('# 混合\n新增\n正文\n修订\n末行')
  await expect.poll(read).toBe('# 混合\r\n新增\r\n正文\n修订\r末行')
})

test('separately picked files with identical names have independent positions, marks and recent entries', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  await page.locator('.preview-content h1').waitFor()
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    const queue = []
    for (const title of ['甲','乙']) {
      const dir = await root.getDirectoryHandle(title, {create:true})
      const file = await dir.getFileHandle('README.md',{create:true})
      const writer = await file.createWritable()
      await writer.write('# ' + title + '\n\n' + '说明文字。\n\n'.repeat(100))
      await writer.close()
      queue.push(file)
    }
    window.showOpenFilePicker = async () => [queue.shift()]
  })
  const preview = page.locator('.preview-content')
  const recent = page.locator('.recent-block .tree-link').filter({hasText:'README.md'})
  const reader = page.getByRole('button',{name:'阅读视图',exact:true})
  const panel = page.locator('.reading-view[open]')
  const top = () => preview.evaluate(el => el.scrollTop)
  for (const [title,y] of [['甲',900],['乙',360]]) {
    await page.keyboard.press('Control+o')
    await expect(preview.locator('h1')).toHaveText(title)
    await reader.click()
    await expect(panel.getByRole('button',{name:'标记为已读'})).toBeEnabled()
    await expect(panel.getByRole('button',{name:'清除标记'})).toHaveCount(0)
    await panel.getByRole('button',{name:'标记为已读'}).click()
    await expect(panel.getByRole('status')).toContainText('已读标记')
    await page.keyboard.press('Escape')
    expect(await top()).toBe(0)
    await preview.evaluate((el,y)=>{el.scrollTop=y},y)
    await expect.poll(top).toBe(y)
  }
  await expect(page.locator('.tab-title').filter({hasText:'README.md'})).toHaveText(['README.md · 1','README.md · 2'])
  await expect(recent).toHaveCount(2)
  await page.keyboard.press('Control+w')
  await expect(preview.locator('h1')).toHaveText('甲')
  await page.keyboard.press('Control+w')
  await page.reload()
  await expect(recent).toHaveCount(2)
  for (const [n,title,y] of [[1,'甲',900],[2,'乙',360]]) {
    await recent.filter({hasText:'README.md · '+n}).click()
    await expect(preview.locator('h1')).toHaveText(title)
    await expect.poll(top).toBeCloseTo(y,-1)
    await reader.click()
    await expect(panel.getByRole('button',{name:'清除标记'})).toBeVisible()
    await page.keyboard.press('Escape')
  }
  await page.evaluate(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('甲')
  })
  await page.getByLabel('打开文件夹',{exact:true}).click()
  await page.locator('.tree-row .tree-link').first().click()
  await expect(preview.locator('h1')).toHaveText('甲')
  await expect(page.locator('.tab-title').filter({hasText:'README.md'})).toHaveCount(2)
  await expect(recent).toHaveCount(2)
  await expect.poll(top).toBeCloseTo(900,-1)
})

test('open, write, undo, conflict, save as and close', async ({page}) => {
  await page.goto('/')
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    window.a = await root.getFileHandle('本地.md', {create:true})
    window.b = await root.getFileHandle('副本.md', {create:true})
    window.writeText = async (file, text) => {
      const writer = await file.createWritable()
      await writer.write(text)
      await writer.close()
    }
    await window.writeText(window.a, '# 初始\r\n正文')
    window.showOpenFilePicker = async () => [window.a]
    window.showSaveFilePicker = async () => window.b
  })
  await page.keyboard.press('Control+o')
  await expect(page.locator('.preview-content h1')).toHaveText('初始')
  await page.keyboard.press('Alt+v')
  const input = page.locator('textarea:visible')
  await input.fill('第一次编辑')
  await expect(page.locator('.tab-dirty')).toHaveCount(1)
  await page.keyboard.press('Control+z')
  await expect(input).toHaveValue('# 初始\n正文')
  await expect(page.locator('.tab-dirty')).toHaveCount(0)
  await input.fill('写入\n换行')
  await page.keyboard.press('Control+s')
  await expect(page.locator('.document-status')).toContainText('已写入磁盘')
  expect(await page.evaluate(async()=> (await window.a.getFile()).text())).toBe('写入\r\n换行')
  await input.fill('保留的修改')
  await page.evaluate(()=>window.writeText(window.a, '外部更新'))
  await page.keyboard.press('Control+s')
  await expect(page.locator('.comparison .removed')).toContainText('外部更新')
  await expect(page.locator('.comparison .added')).toContainText('保留的修改')
  await page.locator('dialog').getByText('取消',{exact:true}).click()
  await page.getByRole('button',{name:'查看差异',exact:true}).click()
  await expect(page.locator('.comparison .removed')).toContainText('外部更新')
  await page.locator('.disk-dialog').getByRole('button',{name:'关闭'}).click()
  await expect(input).toHaveValue('保留的修改')
  await page.keyboard.press('Control+Shift+s')
  await expect(page.locator('.tab-item.active')).toContainText('副本.md')
  expect(await page.evaluate(async()=> (await window.a.getFile()).text())).toBe('外部更新')
  expect(await page.evaluate(async()=> (await window.b.getFile()).text())).toBe('保留的修改')
  await input.fill('未完成')
  await page.locator('.tab-item.active .tab-close').click()
  await page.locator('dialog').getByText('取消',{exact:true}).click()
  await expect(input).toHaveValue('未完成')
  await page.locator('.tab-item.active .tab-close').click()
  await page.locator('dialog').getByText('保存',{exact:true}).click()
  await expect(page.locator('.tab-item')).toHaveCount(1)
  expect(await page.evaluate(async()=> (await window.b.getFile()).text())).toBe('未完成')
  expect(await page.evaluate(()=>localStorage.getItem('file_system_v1')?.includes('未完成'))).toBeFalsy()
})

test('directory search, GBK read/write, PNG clipboard paste and preview',async({ page })=>{
  await page.goto('/')
  await page.evaluate(async bytes=>{
    const root = await navigator.storage.getDirectory()
    const dir = await root.getDirectoryHandle('项目',{create:true})
    window.file = await dir.getFileHandle('笔记.md',{create:true})
    const stream = await window.file.createWritable()
    await stream.write(new Uint8Array(bytes))
    await stream.close()
    window.showDirectoryPicker = async () => dir
  },Array.from(iconv.encode('# 中文笔记\n关键字','gbk')))
  await page.getByLabel('打开文件夹',{exact:true}).click()
  await expect(page.locator('.tree-row')).toHaveCount(1)
  await page.locator('.explorer-search input').fill('关键字')
  await page.locator('.search-hit').click()
  await expect(page.locator('.document-status')).toContainText('GB18030')
  await page.keyboard.press('Alt+v')
  const input = page.locator('textarea:visible')
  await input.fill('新的文件\n')
  await input.evaluate(async el => {
    const image = await new Promise(resolve=>document.createElement('canvas').toBlob(resolve))
    const dt = new DataTransfer()
    dt.items.add(new File([image], 'screen.png',{type:'image/png'}))
    el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,clipboardData:dt}))
  })
  await expect(input).toHaveValue(/images\/paste-.*\.png/)
  await page.keyboard.press('Control+s')
  await expect(page.locator('.document-status')).toContainText('已写入磁盘')
  const bytes=await page.evaluate(async()=>Array.from(new Uint8Array(await (await window.file.getFile()).arrayBuffer())))
  expect(iconv.decode(Buffer.from(bytes),'gbk')).toMatch(/^新的文件\n!\[截图\]/)
  await page.keyboard.press('Alt+v')
  await expect(page.locator('.preview-content img')).toHaveJSProperty('naturalWidth',300)
})
