import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve('dist')
const args = process.argv.slice(2)
const argValue = (name) => {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : null
}
const port = Number(argValue('--port') || process.env.PORT || 4173)
const host = argValue('--host') || process.env.HOST || '127.0.0.1'
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon',
}

if (!fs.existsSync(root)) {
  console.error('dist does not exist, run npm run build first')
  process.exit(1)
}

http
  .createServer((request, response) => {
    const pathname = decodeURIComponent((request.url || '/').split('?')[0])
    let file = path.join(root, pathname === '/' ? 'index.html' : pathname)
    if (!file.startsWith(root)) {
      response.writeHead(403)
      response.end('forbidden')
      return
    }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html')
    const ext = path.extname(file)
    response.writeHead(200, {
      'content-type': types[ext] || 'application/octet-stream',
      'cache-control': 'no-store',
    })
    fs.createReadStream(file).pipe(response)
  })
  .listen(port, host, () => {
    const display = host === '0.0.0.0' ? '本机局域网 IP' : host
    console.log(`Yijian preview: http://${display}:${port}/`)
    if (host === '0.0.0.0') console.log('手机与电脑在同一局域网时，用电脑的局域网 IP 访问。')
  })
