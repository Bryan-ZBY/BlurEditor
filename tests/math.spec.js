import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'

const pasted = String.raw`通过差分计算速度：\
\
\\[\
v_i\approx\frac{x\_{i+1}-x\_{i-1}}{2\Delta t}\
\\]\
\
加速度则可能用：\
\
\\[\
a_i\approx\
\frac{x\_{i+1}-2x_i+x\_{i-1}}{\Delta t^2}\
\\]`

test('pasted differences render offline in preview and HTML export without changing source', async ({ page, context }, info) => {
  await page.goto('/')
  await page.locator('.preview-content h1').waitFor()
  await page.keyboard.press('Control+n')
  const input = page.locator('.editor-textarea:visible')
  const source = pasted + '\n\n' + String.raw`行内 \(v_i\)
\[
\frac{1}{2}
\]
下一段

$$\frac{1}{$$

` + '`\\[x\\]`'
  await input.fill(source)
  await page.keyboard.press('Alt+v')

  async function check(root) {
    const display = root.locator('math[display=block]')
    await expect(display).toHaveCount(3)
    await expect(display.locator('mfrac')).toHaveCount(3)
    await expect(display.first().locator('msub')).toHaveCount(3)
    await expect(display.nth(1).locator('msub')).toHaveCount(4)
    await expect(display.nth(1).locator('msup')).toHaveText('t2')
    await expect(display.first().locator('annotation')).toHaveText(String.raw`v_i\approx\frac{x_{i+1}-x_{i-1}}{2\Delta t}`)
    await expect(root.locator('math:not([display=block]) msub')).toHaveText('vi')
    await expect(root.locator('code')).toHaveText('\\[x\\]')
    await expect(root).toContainText('$$\\frac{1}{$$')
    const fraction = display.first().locator('mfrac')
    const [num, den] = await fraction.locator(':scope > *').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().y))
    expect(den).toBeGreaterThan(num)
  }

  await check(page.locator('.preview-content'))
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name:'导出', exact:true }).click()
  await page.getByText('导出离线 HTML').click()
  const file = info.outputPath('math.html')
  await (await download).saveAs(file)
  await context.setOffline(true)
  const reader = await context.newPage()
  await reader.goto(pathToFileURL(file).href)
  await check(reader.locator('main'))
  await page.keyboard.press('Alt+v')
  await expect(input).toHaveValue(source)
})
