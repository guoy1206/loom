const { chromium } = require('playwright')
const { createServer } = require('http')
const { spawn } = require('child_process')
const assert = require('assert/strict')
;(async () => {
  const ok = '<html><body><button onclick="this.innerText=42">计算</button></body></html>'
  const replies = [
    '实现计算',
    '<html><body><script>badCall()</script></body></html>',
    ok,
    '改为重算',
    ok.replace('计算', '重算'),
  ]
  const mock = createServer((req, res) => {
    req.resume()
    res.end(JSON.stringify({ choices: [{ message: { content: replies.shift() } }] }))
  }).listen(33221, '127.0.0.1')
  const proc = spawn(process.execPath, ['server.mjs'], {
    env: {
      ...process.env,
      PORT: '33222',
      OPENAI_API_KEY: 'test',
      OPENAI_BASE_URL: 'http://127.0.0.1:33221',
    },
  })
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const p = await browser.newPage()
    p.setDefaultTimeout(5500)
    await p.goto('http://127.0.0.1:33222')
    const input = p.locator('textarea')
    await input.fill('计算器')
    await input.press('Enter')
    await p.getByText(/已自动修复启动错误/).waitFor()
    const frame = p.frameLocator('.stage iframe')
    await frame.getByText('计算').click()
    await frame.getByText('42').waitFor()
    await input.fill('改成重算')
    await input.press('Enter')
    await frame.getByText('重算').waitFor()
    await p.waitForSelector('[data-a="restore:1"]')
    assert.equal(replies.length, 0)
    console.log('PASS: browser -> API -> simulated model -> runtime error -> auto-repair -> edit')
  } finally {
    await browser.close()
    proc.kill()
    mock.close()
  }
})()
