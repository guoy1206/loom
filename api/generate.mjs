import { Script } from 'node:vm'
const quotas = new Map()
function limit(id, max) {
  const now = Date.now()
  for (const [key, v] of quotas) if (v.until <= now) quotas.delete(key)
  if (!quotas.has(id)) quotas.set(id, { count: 0, until: now + 3600000 })
  return ++quotas.get(id).count > max
}
export function validate(html) {
  if (!/<body[\s>]/i.test(html) || !/<\/html>/i.test(html) || html.length > 60000)
    throw Error('请生成完整 HTML，控制在 60000 字符内')
  if (/<script[^>]+(?:src\s*=|type=["']module)/i.test(html)) throw Error('只能使用内联普通脚本')
  for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new Script(m[1])
}
async function complete(system, user, tokens) {
  const response = await fetch(
    (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '') +
      '/chat/completions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + process.env.OPENAI_API_KEY,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        max_tokens: tokens,
      }),
      signal: AbortSignal.timeout(85000),
    },
  )
  if (!response.ok) throw Error('模型请求失败（' + response.status + '），请检查服务端配置与额度')
  const data = await response.json()
  const content = data.choices?.[0]?.message?.content
  if (typeof content !== 'string' || !content.trim()) throw Error('模型未返回内容')
  return content.trim().replace(/^```(?:html)?\s*|\s*```$/gi, '')
}
export default async function generate(req, res) {
  const enabled = !!process.env.OPENAI_API_KEY
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'GET')
    return res.end(
      JSON.stringify({
        enabled,
        model: enabled ? process.env.OPENAI_MODEL || 'gpt-4.1-mini' : null,
      }),
    )
  if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json'))
    return res.writeHead(415).end()
  if (!enabled) return res.writeHead(503).end()
  let input
  try {
    if (req.body) input = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
    else {
      const chunks = []
      let n = 0
      for await (const chunk of req) {
        if ((n += chunk.length) > 300000) throw Error()
        chunks.push(chunk)
      }
      input = JSON.parse(Buffer.concat(chunks).toString())
    }
    for (const [key, max] of Object.entries({ prompt: 2000, html: 60000, error: 500 })) {
      const s = input[key] ?? ''
      if (typeof s !== 'string' || s.length > max) throw Error()
    }
    if (!input.prompt?.trim()) throw Error()
  } catch {
    return res.writeHead(400).end()
  }
  if (
    limit(req.headers['x-vercel-forwarded-for'] || req.socket.remoteAddress, 20) ||
    limit('total', 80)
  )
    return res.writeHead(429).end()
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
  const send = (obj) => res.write(JSON.stringify(obj) + '\n')
  try {
    const { prompt, html = '', error = '' } = input
    send({ status: error ? '定位运行错误' : '分析需求并制定计划' })
    const plan = error
      ? '修复运行错误，保留原功能'
      : await complete(
          '你是应用设计师。用中文给出三条具体实施步骤，共不超过100字，纯文本。仅规划离线前端。',
          prompt + '\n已有应用摘要：' + html.slice(0, 1200),
          400,
        )
    send({ plan, status: '编写页面与交互逻辑' })
    const system =
      '只输出完整单文件 HTML，含 body 和普通内联 JS、CSS。遵循用户语言，制作精美响应式应用，所有功能真实可用，适配宽度360px。禁止外部资源、网络、导航、弹窗、表单跳转和 localStorage。持久化请使用 window.loom?.load() 读取之前保存的 JSON 对象，window.loom?.save(obj) 保存完整状态。保留现有功能与数据格式。代码简洁，控制在5000 tokens。'
    let source = await complete(system, JSON.stringify({ prompt, plan, html, error }), 7500)
    send({ status: '检查文档与脚本语法' })
    try {
      validate(source)
    } catch (e) {
      send({ status: '修复代码格式或语法' })
      source = await complete(
        system,
        JSON.stringify({ prompt, html: source, error: e.message }),
        7500,
      )
      validate(source)
    }
    send({ html: source })
  } catch (e) {
    send({
      error: e.message.startsWith('模型')
        ? e.message
        : '生成未完成，请检查模型连接或简化需求后重试。',
    })
  }
  res.end()
}
