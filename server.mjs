import http from 'node:http'
import { readFile } from 'node:fs/promises'
import generate from './api/generate.mjs'
try {
  process.loadEnvFile()
} catch (e) {
  if (e.code !== 'ENOENT') throw e
}
const types = {
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  svg: 'image/svg+xml',
  txt: 'text/plain',
}
http
  .createServer(async (req, res) => {
    try {
      const path = req.url.split('?')[0]
      if (path === '/api/generate') return await generate(req, res)
      const file = path === '/' ? 'index.html' : path.slice(1)
      if (!/^[\w-]+\.(html|js|css|svg|txt)$/.test(file)) throw Error()
      const data = await readFile(new URL('./public/' + file, import.meta.url))
      res.setHeader('Content-Type', types[file.split('.').pop()] + '; charset=utf-8')
      res.end(data)
    } catch {
      res.writeHead(404).end()
    }
  })
  .listen(Number(process.env.PORT) || 33219, '127.0.0.1', () => console.log('Loom ready'))
