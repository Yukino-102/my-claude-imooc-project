import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const distDir = resolve('dist')
let html = readFileSync(join(distDir, 'index.html'), 'utf8')

function asset(path) {
  return readFileSync(join(distDir, path.replace(/^\.\//, '')), 'utf8')
}

html = html.replace(
  /<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g,
  (_, href) => `<style>\n${asset(href)}\n</style>`,
)

html = html.replace(
  /<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g,
  (_, src) => {
    const js = asset(src).replace(/<\/script/gi, '<\\/script')
    return `<script type="module">\n${js}\n</script>`
  },
)

html = html.replace(/<link rel="modulepreload"[^>]*>/g, '')

try {
  const icon = readFileSync(join(distDir, 'icon.svg'), 'utf8')
  const dataUri = `data:image/svg+xml;base64,${Buffer.from(icon).toString('base64')}`
  html = html.replace(/href="\.?\/?icon\.svg"/g, `href="${dataUri}"`)
} catch {
  // 图标可选
}

html = html.replace(/<link rel="manifest"[^>]*>/g, '')

const output = process.argv[2] ?? '每日账本.html'
writeFileSync(output, html)
console.log(
  `single-file build -> ${output} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB)`,
)
