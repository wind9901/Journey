import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter(f => f.isFile() && f.name !== 'sw.js')
  .map(f => (f.parentPath + '/' + f.name).replaceAll('\\', '/').slice(5)).sort()
const hash = createHash('sha256')
for (const path of files) hash.update(path).update(readFileSync('dist/' + path))
const worker = readFileSync('scripts/worker.js', 'utf8')
const version = hash.update(worker).digest('hex').slice(0, 16)
writeFileSync('dist/sw.js', `const files = ${JSON.stringify(files)}, version = '${version}'\n${worker}`)
