import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { THEME_OPTIONS } from '../src/composables/useTheme.js'

const source = [
  '// 保留换行和缩进',
  'function label(book, limit = 3) {',
  "  return book.title || '未命名'",
  '}'
].join('\n')

async function openCode(page, info, body) {
  await page.goto(pathToFileURL('dist/index.html').href)
  await page.locator('.top-bar').waitFor()
  await page.keyboard.press('Control+n')
  await page.locator('.editor-textarea:visible').fill(['# 示例', '', '~~~' + info, body, '~~~'].join('\n'))
  await page.keyboard.press('Alt+v')
  await page.locator('.preview-content .code-block-wrapper').waitFor()
}

async function openExample(page) {
  await page.goto(pathToFileURL('dist/index.html').href)
  await page.locator('.top-bar').waitFor()
  await page.keyboard.press('Control+n')
  await page.locator('textarea:visible').fill([
    '正文含有 `inline`', '', '~~~js', source, '~~~', '', '~~~', 'a'.repeat(190), '~~~'
  ].join('\n'))
  await page.keyboard.press('Alt+v')
  await page.locator('.hljs-comment').first().waitFor()
}

test('syntax colors remain readable on each code surface, including black code panels in every light theme', async ({ page }) => {
  await openExample(page)
  const first = page.locator('.code-block-wrapper').first()
  for (const { id, dark } of THEME_OPTIONS) {
    await expect(page.locator('html')).toHaveAttribute('data-theme', id)
    const ratios = await first.evaluate(block => {
      const luminance = css => css.match(/[\d.]+/g).slice(0, 3).map(n => Number(n) / 255)
        .map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
        .reduce((sum, n, i) => sum + n * [.2126, .7152, .0722][i], .05)
      const bg = luminance(getComputedStyle(block).backgroundColor)
      return Array.from(block.querySelectorAll('code, code span, .code-language, .copy-btn'), el => {
        const fg = luminance(getComputedStyle(el).color)
        return Math.max(bg, fg) / Math.min(bg, fg)
      })
    })
    expect(Math.min(...ratios), id).toBeGreaterThanOrEqual(4.5)
    const code = first.locator('pre code')
    await expect(code).toHaveCSS('font-family', /^Consolas,/)
    await expect(code).toHaveCSS('font-size', '14px')
    await expect(code).toHaveCSS('line-height', '22.4px')
    if (id === 'paper') {
      await expect(page.locator('.preview-wrapper')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
      await expect(page.locator('p code')).not.toHaveCSS('background-color', 'rgb(13, 13, 13)')
    }
    if (!dark || id === 'ink') {
      await expect(first).toHaveCSS('background-color', 'rgb(13, 13, 13)')
      await expect(first.locator('pre')).toHaveCSS('background-color', 'rgb(13, 13, 13)')
      await expect(first.locator('.code-block-header')).toHaveCSS('background-color', 'rgb(21, 27, 36)')
      await expect(code).toHaveCSS('color', 'rgb(226, 232, 240)')
      await expect(first.locator('.hljs-keyword').first()).toHaveCSS('color', 'rgb(255, 123, 114)')
      await expect(first.locator('.hljs-keyword').first()).toHaveCSS('font-weight', '400')
      await expect(first.locator('.hljs-title').first()).toHaveCSS('color', 'rgb(255, 166, 87)')
      await expect(first.locator('.hljs-string')).toHaveCSS('color', 'rgb(165, 214, 255)')
      await expect(first.locator('.hljs-number')).toHaveCSS('color', 'rgb(121, 192, 255)')
      await expect(first.locator('.hljs-comment')).toHaveCSS('color', 'rgb(139, 148, 158)')
    }
    await page.keyboard.press('Alt+n')
  }
  await page.setViewportSize({ width: 375, height: 740 })
  const raw = page.locator('.code-block-wrapper').last().locator('pre')
  expect(await raw.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test('export keeps the paper code palette and copies only the original source', async ({ page, context }, testInfo) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {value: {
      writeText: async text => { window.copied = text }
    }})
  })
  await openExample(page)
  await page.keyboard.press('Alt+n')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name:'导出', exact:true }).click()
  await page.getByText(/^导出(?:离线)?\s*HTML$/).first().click()
  const file = testInfo.outputPath('code.html')
  await (await download).saveAs(file)
  const html = await context.newPage()
  await html.route('https://**/*', route => route.abort())
  await html.goto(pathToFileURL(file).href)
  const colors = []
  for (const view of [page, html]) {
    const block = view.locator('.code-block-wrapper').first()
    await expect(block).toHaveCSS('background-color', 'rgb(13, 13, 13)')
    await expect(block.locator('.code-block-header')).toHaveCSS('background-color', 'rgb(21, 27, 36)')
    await expect(block.locator('code')).toHaveCSS('font-family', /^Consolas,/)
    await expect(block.locator('code')).toHaveCSS('line-height', '22.4px')
    colors.push(await block.evaluate(el => ['code', '.hljs-keyword', '.hljs-comment', '.hljs-string']
      .map(selector => getComputedStyle(el.querySelector(selector)).color)))
    const copy = block.locator('.copy-btn')
    await copy.click()
    await expect(copy).toHaveText('已复制')
    expect(await view.evaluate(() => window.copied)).toBe(source)
  }
  expect(colors[0]).toEqual(colors[1])
  await expect(html.locator('.copy-btn').first()).toHaveText('复制')
})

test('diff and patch keep change highlights, context and raw text in the reader and offline', async ({ page, context }, testInfo) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async text => { window.copied = text }
    } })
  })
  const diff = [
    '--- a/test.cpp', '+++ b/test.cpp', '@@ -1,2 +1,2 @@',
    ' context', '- auto before = "<old>";', '+ auto after = "' + 'abc'.repeat(100) + '";'
  ].join('\n')
  await page.goto(pathToFileURL('dist/index.html').href)
  await page.locator('.top-bar').waitFor()
  await page.keyboard.press('Control+n')
  await page.locator('textarea:visible').fill(['~~~diff', diff, '~~~', '', '~~~patch', diff, '~~~'].join('\n'))
  await page.keyboard.press('Alt+v')
  await page.locator('.hljs-addition').first().waitFor()
  await page.keyboard.press('Alt+l')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'whitejade')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name:'导出', exact:true }).click()
  await page.getByText('导出离线 HTML').click()
  const file = testInfo.outputPath('diff.html')
  await (await download).saveAs(file)
  await context.setOffline(true)
  const exported = await context.newPage()
  await exported.goto(pathToFileURL(file).href)
  for (const view of [page, exported]) {
    for (const lang of ['diff', 'patch']) {
      const block = view.locator('[data-lang="' + lang + '"]')
      await expect(block).toHaveCSS('background-color', 'rgb(13, 13, 13)')
      const added = block.locator('.hljs-addition')
      const removed = block.locator('.hljs-deletion')
      await expect(added).toHaveCSS('color', 'rgb(175, 245, 180)')
      await expect(added).toHaveCSS('background-color', 'rgb(3, 58, 22)')
      await expect(removed).toHaveCSS('color', 'rgb(255, 220, 215)')
      await expect(removed).toHaveCSS('background-color', 'rgb(103, 6, 12)')
      await expect(block.locator('.hljs-comment')).toHaveCount(2)
      await expect(block.locator('.hljs-meta')).toHaveCSS('background-color', 'rgb(12, 45, 75)')
      await expect(block.locator('.code-row').nth(3)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await block.getByText('行号').click()
      expect(await added.evaluate(el => el.getClientRects().length)).toBeGreaterThan(1)
      expect(await removed.evaluate(el => el.offsetWidth < el.parentElement.offsetWidth)).toBe(true)
      await block.getByText('换行').click()
      await expect(block).toHaveClass(/numbered nowrap/)
      expect(await added.evaluate(el => el.getClientRects().length)).toBe(1)
      await block.locator('.copy-btn').click()
      expect(await view.evaluate(() => window.copied)).toBe(diff)
    }
  }
})

test('fence annotations, keyboard selection and copying work in the preview and offline reader', async ({page, context}, info) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {value:{ writeText: async text => { window.copied = text } }})
  })
  const lines = ['/* example', '   多行注释 */', '', '  const name = "<file>"', '  return name', '']
  await openCode(page, 'js title="src/示例 {1} & test.js" {2,4-5,0,98-999999999}', lines.join('\n'))
  const download = page.waitForEvent('download')
  await page.getByRole('button', {name:'导出', exact:true}).click()
  await page.getByText('导出离线 HTML').click()
  const path = info.outputPath('code-reader.html')
  await (await download).saveAs(path)
  await context.setOffline(true)
  const exported = await context.newPage()
  await exported.goto(pathToFileURL(path).href)
  for (const view of [page, exported]) {
    await view.bringToFront()
    await view.emulateMedia({reducedMotion:'reduce'})
    const block = view.locator('.code-block-wrapper').first()
    await expect(block.locator('.code-filename')).toHaveText('src/示例 {1} & test.js')
    await expect(block.locator('.code-count')).toHaveText('6 行')
    await expect(block.locator('.code-emphasis')).toHaveText([lines[1], lines[3], lines[4]])
    await expect(block.locator('.hljs-comment')).toHaveCount(2)
    await block.getByText('行号', {exact:true}).click()
    const numbers = block.locator('.code-line-number')
    await numbers.nth(3).click()
    await numbers.nth(1).click({modifiers:['Shift']})
    await expect(block.locator('.code-range')).toHaveText('第 2–4 行')
    await expect(block.locator('.code-selected')).toHaveCount(3)
    await view.keyboard.press('Control+c')
    await expect.poll(()=>view.evaluate(()=>window.copied)).toBe(lines.slice(1,4).join('\n'))
    await view.keyboard.press('Shift+ArrowDown')
    await expect(numbers.nth(2)).toBeFocused()
    await expect(block.locator('.code-selected')).toHaveCount(2)
    await block.locator('.copy-btn').click()
    expect(await view.evaluate(()=>window.copied)).toBe(lines.slice(2,4).join('\n'))
    await block.locator('.code-expand').click()
    const reader = view.getByRole('dialog', {name:'全屏代码阅读'})
    await expect(reader.locator('.code-selected')).toHaveCount(2)
    await reader.locator('.code-range').click()
    await reader.getByText('换行', {exact:true}).click()
    await reader.locator('.copy-btn').click()
    expect(await view.evaluate(()=>window.copied)).toBe(lines.join('\n'))
    await reader.getByRole('button', {name:'退出全屏'}).click()
    await expect(reader).toHaveCount(0)
    await expect(block).not.toHaveClass(/nowrap/)
    await expect(block.locator('.code-selected')).toHaveCount(2)
    await block.locator('.code-language').click()
    await expect(block.locator('.code-summary')).toHaveText('/* example …')
    await expect(block.locator('pre')).toBeHidden()
    await block.locator('.code-expand').click()
    await expect(reader.locator('pre')).toBeVisible()
    await view.keyboard.press('Escape')
    await expect(reader).toHaveCount(0)
    await expect(block.locator('pre')).toBeHidden()
    await block.locator('.code-summary').click()
    await expect(block.locator('pre')).toBeVisible()
    await expect(block.locator('.code-selected')).toHaveCount(0)
    expect(await block.locator('code').textContent()).toBe(lines.join('\n'))
  }
})

test('long code keeps the current line in view when entering fullscreen and returns to the same position', async ({page}) => {
  const lines = Array.from({length:180}, (_, i) => 'const row' + i + ' = ' + i)
  await openCode(page, 'js filename="very long <img src=invalid> name.js" highlight="1,8-9"', lines.join('\n'))
  const root = page.locator('.preview-content')
  const block = root.locator('.code-block-wrapper')
  await expect(block.locator('.code-filename')).toHaveText('very long <img src=invalid> name.js')
  await expect(block.locator('img')).toHaveCount(0)
  await expect(block.locator('.code-emphasis')).toHaveCount(3)
  await block.locator('.code-row').nth(99).evaluate(row=>row.scrollIntoView({block:'start',behavior:'instant'}))
  const before = await root.evaluate(el=>el.scrollTop)
  await expect(block.locator('.code-expand')).toBeInViewport()
  await block.locator('.code-expand').click()
  const reader = page.locator('dialog.code-reader')
  await expect(reader.locator('.code-row').nth(99)).toBeInViewport()
  await reader.locator('pre').evaluate(el=>el.scrollTop=0)
  await page.keyboard.press('Escape')
  await expect(reader).toHaveCount(0)
  await expect(block.locator('.code-expand')).toBeFocused()
  expect(await root.evaluate(el=>el.scrollTop)).toBe(before)
  await block.locator('.code-language').click()
  await expect(block.locator('.code-summary')).toBeInViewport()
  await block.locator('.code-summary').click()
  await page.setViewportSize({width:375, height:740})
  await block.getByText('行号', {exact:true}).click()
  await block.locator('.code-line-number').first().click()
  await expect(block.locator('.code-range')).toBeVisible()
  const header = block.locator('.code-block-header')
  expect(await header.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
})
