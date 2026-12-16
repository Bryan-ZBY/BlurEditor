import { execFileSync } from 'node:child_process'
import { copyFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

// Keep Tauri's unused platform variants with the other build artifacts.
const output = 'src-tauri/target/icons'
execFileSync(process.execPath, [
  'node_modules/@tauri-apps/cli/tauri.js', 'icon', 'favicon.svg', '--output', output
])
await mkdir('src-tauri/icons', { recursive: true })
for (const name of ['icon.ico', 'icon.png']) {
  await copyFile(join(output, name), join('src-tauri/icons', name))
}
