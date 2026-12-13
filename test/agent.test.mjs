import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import generate, { validate } from '../api/generate.mjs'
import { offline, examples } from '../public/examples.js'

test('all examples compile, changes preserve options and escape embedded tags', () => {
  for (const [, , prompt] of examples) validate(offline(prompt).html)
  const v = offline('15分钟番茄钟')
  const next = offline('改成深色模式，标题改为</script>', v.spec)
  assert.equal(next.spec.minutes, 15)
  assert.equal(next.spec.dark, true)
  validate(next.html)
  assert.throws(() => offline('天气预报'))
  assert.throws(() => offline('增加音乐', v.spec))
})
test('checks reject invalid scripts and incomplete HTML', () => {
  assert.throws(() => validate('<body><script>const = 2</script></body></html>'))
  assert.throws(() => validate('<html><body>'))
  assert.throws(() => validate('<body><script src="other.js"></script></body></html>'))
})
test('API runs planning, generation, one syntax repair and error handling', async (t) => {
  async function serve(fn) {
    const server = createServer(fn).listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => server.close())
    return 'http://127.0.0.1:' + server.address().port
  }
  const html = '<html><body>ok</body></html>'
  const replies = ['规划步骤', '<body><script>let = !</script></body></html>', html, html]
  const calls = []
  process.env.OPENAI_BASE_URL = await serve(async (req, res) => {
    let body = ''
    for await (const part of req) body += part
    calls.push(JSON.parse(body))
    if (!replies.length) return res.writeHead(502).end()
    res.end(JSON.stringify({ choices: [{ message: { content: replies.shift() } }] }))
  })
  process.env.OPENAI_API_KEY = 'test-only'
  const url = await serve(generate)
  const post = (body) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  const stream = async (body) =>
    (await (await post(body)).text())
      .trim()
      .split('\n')
      .map((s) => JSON.parse(s))
  assert.equal((await post({ prompt: '' })).status, 400)
  assert.equal((await post({ prompt: 'x'.repeat(2001) })).status, 400)
  const events = await stream({ prompt: '做个清单' })
  assert.equal(events[1].plan, '规划步骤')
  assert.equal(events.at(-1).html, html)
  assert.equal(calls.length, 3)
  assert.equal((await stream({ prompt: '修改', html, error: 'runtime error' })).at(-1).html, html)
  assert.equal(calls.length, 4)
  assert.match((await stream({ prompt: 'hello' })).at(-1).error, /502/)
  delete process.env.OPENAI_API_KEY
  assert.equal((await post({ prompt: 'hello' })).status, 503)
  assert.equal((await (await fetch(url)).json()).enabled, false)
})
