import icons from './icons.js'
import { examples, offline } from './examples.js'
import { mount } from './preview.js'
const $ = (q) => document.querySelector(q)
const root = $('#root'),
  head = $('#head'),
  dialog = $('#dialog')
const esc = (t) =>
  String(t)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
function icon(name) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    icons[name]
      .map(
        ([tag, a]) =>
          '<' +
          tag +
          ' ' +
          Object.entries(a)
            .map(([k, v]) => k + '="' + v + '"')
            .join(' ') +
          '/>',
      )
      .join('') +
    '</svg>'
  )
}
const btn = (action, name, label = '', cls = '', title = label) =>
  `<button type="button" data-a="${action}" class="${cls}" title="${title}" aria-label="${title}">${name ? icon(name) : ''}${label ? '<span>' + label + '</span>' : ''}</button>`
const brand = '<button class="brand" data-a="home"><img src="/logo.svg" alt="">Loom</button>'
const date = (t) =>
  new Date(t).toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
let timeout
function toast(msg) {
  clearTimeout(timeout)
  $('#toast').hidden = false
  $('#toast').textContent = msg
  timeout = setTimeout(() => ($('#toast').hidden = true), 4200)
}
function modal(title, body) {
  dialog.innerHTML =
    '<div class="spread"><h2>' +
    title +
    '</h2>' +
    btn('close', 'X', '', '', '关闭') +
    '</div>' +
    body
  dialog.showModal()
}
let db,
  projects = [],
  current,
  config = {},
  mode = 'offline',
  busy = false,
  controller,
  dispose = () => {},
  mobile = false,
  tab = 'preview',
  status = '',
  plan = '',
  failure = '',
  draft = ''
const active = () => current?.versions[current.selected]
async function init() {
  try {
    db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('loom-studio', 1)
      request.onupgradeneeded = () =>
        request.result.createObjectStore('projects', { keyPath: 'id' })
      request.onsuccess = () => resolve(request.result)
      request.onerror = reject
    })
    projects = await new Promise((resolve, reject) => {
      const r = db.transaction('projects').objectStore('projects').getAll()
      r.onsuccess = () => resolve(r.result)
      r.onerror = reject
    })
  } catch {
    toast('浏览器存储不可用，项目仅在本次页面中保留')
  }
  try {
    config = await (await fetch('/api/generate', { signal: AbortSignal.timeout(4000) })).json()
  } catch {}
  mode = config.enabled ? 'ai' : 'offline'
  route()
  window.onhashchange = route
}
function store(project, remove = false) {
  if (!db) return
  try {
    const tx = db.transaction('projects', 'readwrite')
    tx.onabort = () => toast('保存失败，请检查浏览器存储空间')
    const table = tx.objectStore('projects')
    if (remove) table.delete(project.id)
    else table.put(project)
  } catch {
    toast('项目保存失败，请下载源码备份')
  }
}
function route() {
  if (busy) {
    controller?.abort()
    busy = false
  }
  dispose()
  sizeObserver.disconnect()
  current = projects.find((p) => p.id === location.hash.slice(1))
  mobile = false
  tab = 'preview'
  failure = ''
  draft = ''
  if (current) {
    mode = active().spec ? 'offline' : 'ai'
    studio()
    preview()
  } else home(location.hash === '#projects')
}
const sizeObserver = new ResizeObserver((entries) => {
  for (const { target, contentRect } of entries)
    target.firstElementChild.style.transform = 'scale(' + (contentRect.width * 0.84) / 900 + ')'
})
function waves() {
  let paths = ''
  for (let i = 0; i < 46; i++) {
    const y = i * 3
    paths +=
      '<path d="M -30 ' +
      (106 + y) +
      ' C 160 ' +
      (80 + y * 1.54) +
      ' 160 ' +
      (420 - y * 0.34) +
      ' 460 ' +
      (375 + y * 0.42) +
      ' S 1020 ' +
      (410 + y * 0.25) +
      ' 1160 ' +
      (253 + y) +
      ' S 1370 ' +
      (72 + y * 1.3) +
      ' 1500 ' +
      (125 + y * 1.05) +
      '"/>'
  }
  return `<svg class="waves" viewBox="0 0 1440 490" preserveAspectRatio="none"><defs><linearGradient id="fade"><stop stop-color="#ff8958" stop-opacity=".55"/><stop offset=".38" stop-color="#ffbe81" stop-opacity=".06"/><stop offset=".62" stop-color="#ffbe81" stop-opacity=".06"/><stop offset="1" stop-color="#ff7542" stop-opacity=".56"/></linearGradient></defs><g stroke="url(#fade)" stroke-width=".95" fill="none">${paths}</g></svg>`
}
function composer() {
  return `<form class="composer"><textarea maxlength="2000" required aria-label="应用需求" placeholder="${current ? '描述你想做的修改…' : '描述你的想法，比如「做一个可以统计收支的记账本」…'}">${esc(draft)}</textarea><div class="spread">
  ${btn('model', 'Sparkles', mode === 'offline' ? '离线体验' : esc(config.model || 'AI 模型'), 'model').replace('</button>', icon('ChevronDown') + '</button>')}
  <div class="flex">${current ? '' : '<span class="hint">Shift + Enter 换行</span>'}${busy ? btn('cancel', 'Square', '', 'send', '停止生成') : '<button class="send" aria-label="开始生成" title="开始生成">' + icon('ArrowUp') + '</button>'}</div></div></form>`
}
function home(history) {
  document.body.className = ''
  head.innerHTML =
    brand +
    '<div class="actions">' +
    btn('projects', 'FolderOpen', '我的项目') +
    btn('about', '', 'L', 'avatar', '本地工作区') +
    '</div>'
  root.innerHTML = `<section class="hero">${waves()}<h1>把想法，变成<span>应用。</span></h1><p class="subtitle">用自然语言描述需求，在对话中构建、预览和迭代。</p>${composer()}</section>
  <section class="library"><div class="nav">${btn('home', 'LayoutGrid', '灵感模板', history ? '' : 'active')}${btn('projects', 'Clock3', '最近项目', history ? 'active' : '')}<small>${projects.length}</small></div><div class="grid"></div></section>`
  if (history) {
    $('.grid').innerHTML = projects.length
      ? projects
          .sort((a, b) => b.updated - a.updated)
          .map(
            (p) =>
              `<article class="project spread"><button data-a="open:${p.id}"><b>${esc(p.name)}</b><small>${date(p.updated)} · V${p.selected + 1}</small></button>${btn('delete:' + p.id, 'Trash2', '', '', '删除项目')}</article>`,
          )
          .join('')
      : '<div class="empty" style="grid-column:1/-1">这里会自动保存你创建的应用。<br><br>' +
        btn('home', 'Plus', '创建第一个应用', 'dark') +
        '</div>'
  } else {
    $('.grid').innerHTML = examples
      .map(
        ([name, title, , ico], i) =>
          `<button class="card" data-a="example:${i}"><div class="cover c${i}"><iframe sandbox="allow-scripts" tabindex="-1" inert title="${title}示例"></iframe></div><div class="caption">${icon(ico)}<strong>${name}</strong><span>${title}</span>${icon('ArrowUpRight')}</div></button>`,
      )
      .join('')
    document.querySelectorAll('.cover').forEach((cover, i) => {
      cover.firstElementChild.srcdoc = offline(examples[i][2]).html
      sizeObserver.observe(cover)
    })
  }
}
function studio() {
  document.body.className = 'studio' + (busy ? ' chat' : '')
  head.innerHTML =
    '<div class="flex">' +
    brand +
    '<span class="crumb">' +
    esc(current.name) +
    '</span></div><div class="actions">' +
    btn('switch', 'PanelLeft', '', 'mobileOnly', '切换对话和预览') +
    btn('history', 'History', '版本') +
    btn('download', 'Download', '下载', 'dark') +
    '</div>'
  root.innerHTML = `<section class="workspace"><aside><div class="messages"></div><div class="chips"></div><div id="input"></div></aside>
  <section class="canvas"><div class="tools"><div class="flex">${btn('preview', 'Monitor', '预览')}${btn('code', 'CodeXml', '源码')}</div><div class="flex">${btn('desktop', 'Monitor', '', '', '桌面宽度')}${btn('mobile', 'Smartphone', '', '', '手机宽度')}${btn('refresh', 'RotateCw', '', '', '重新加载')}</div></div>
  <div class="stage"><div class="placeholder"><img src="/logo.svg" alt=""><span>等待生成应用</span></div></div></section></section>`
  messages()
  input()
  view()
}
function input() {
  $('#input').innerHTML = composer()
  $('.chips').innerHTML =
    busy || mode === 'ai' || !active()
      ? ''
      : ['切换深色模式', '改成蓝色主题', '切换浅色模式']
          .map((s, i) => btn('chip:' + i, '', s))
          .join('')
}
function messages() {
  const box = $('.messages')
  const badge = '<b class="flex">' + icon('Sparkles') + ' Loom</b>'
  const chain = []
  for (let i = current.selected; i >= 0; i = current.versions[i].parent ?? i - 1) chain.unshift(i)
  box.innerHTML = chain
    .map((i) => {
      const v = current.versions[i]
      return `<div class="bubble">${esc(v.prompt)}</div><div class="reply">${badge}<p>${esc(v.plan)}</p><div class="ok flex">${icon('Check')}已生成 · ${v.spec ? '离线模板' : 'AI 模型'}</div>${btn('restore:' + i, 'History', 'V' + (i + 1) + (i === current.selected ? ' · 当前版本' : ' · 恢复'))}</div>`
    })
    .join('')
  if (busy || failure)
    box.innerHTML +=
      '<div class="bubble">' +
      esc(draft) +
      '</div><div class="reply">' +
      badge +
      '<p>' +
      esc(plan) +
      '</p><div class="flex">' +
      icon(failure ? 'CircleAlert' : 'LoaderCircle') +
      esc(failure || status) +
      '</div>' +
      (failure ? btn('retry', 'RefreshCw', '重试') : '') +
      '</div>'
  box.scrollTop = box.scrollHeight
}
function view() {
  for (const b of document.querySelectorAll('.tools button'))
    b.classList.toggle('active', [tab, mobile ? 'mobile' : 'desktop'].includes(b.dataset.a))
  const frame = $('.stage iframe')
  if (frame) {
    frame.hidden = tab !== 'preview'
    frame.classList.toggle('mobile', mobile)
  }
  $('.stage pre')?.remove()
  if (tab === 'code' && active()) {
    const code = document.createElement('pre')
    code.textContent = active().html
    $('.stage').append(code)
  }
}
function preview() {
  dispose()
  const v = active()
  if (!v) return
  dispose = mount(
    $('.stage'),
    v.html,
    v.state,
    (s) => saveState(v, s),
    (error) => {
      toast('预览发生错误：' + error)
      document.body.classList.add('chat')
      $('textarea').value = '请修复运行错误：' + error
    },
    () => {},
  )
  view()
}
function saveState(v, s) {
  try {
    if (JSON.stringify(s).length > 300000) throw Error()
    v.state = s
    if (active() === v) store(current)
  } catch {
    toast('应用数据过大或格式不支持，未保存')
  }
}
async function request(prompt, html, signal, error = '') {
  const res = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, html, error }),
    signal,
  })
  if (!res.ok)
    throw Error(res.status === 429 ? '本小时生成次数已达上限' : '模型不可用，请检查配置或稍后重试')
  let buffer = ''
  for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) {
      const event = JSON.parse(line)
      if (event.error) throw Error(event.error)
      if (event.html) return { html: event.html }
      if (event.plan && !error) plan = event.plan
      status = event.status
      messages()
    }
  }
  throw Error('连接中断，请重试')
}
function check(v, signal) {
  return new Promise((resolve, reject) => {
    let started = false
    const done = () => {
      started = true
      signal.removeEventListener('abort', abort)
      resolve()
    }
    const bad = (reason) => {
      if (started) {
        toast('预览发生错误：' + reason)
        document.body.classList.add('chat')
        $('textarea').value = '请修复运行错误：' + reason
        return
      }
      signal.removeEventListener('abort', abort)
      reject(Error(reason))
    }
    const abort = () => bad('已停止')
    signal.addEventListener('abort', abort)
    dispose()
    dispose = mount($('.stage'), v.html, v.state, (s) => saveState(v, s), bad, done)
    $('.stage iframe').classList.add('checking')
  })
}
async function build(prompt) {
  if (busy || !prompt.trim()) return
  if (!current) {
    current = { id: crypto.randomUUID(), name: prompt.slice(0, 24), selected: -1, versions: [] }
    history.replaceState(null, '', '#' + current.id)
    sizeObserver.disconnect()
  }
  const before = active()
  failure = ''
  plan = ''
  draft = prompt
  status = '准备生成'
  busy = true
  controller = new AbortController()
  const { signal } = controller
  if (!$('.workspace')) studio()
  else {
    messages()
    input()
    document.body.classList.add('chat')
  }
  try {
    let result
    if (mode === 'offline') {
      result = offline(prompt, before?.spec)
      plan =
        (before ? '已调整应用设置' : '已创建' + examples[result.spec.index][1]) +
        '。可继续修改主题色、深浅模式或标题。'
    } else result = await request(prompt, before?.html || '', signal)
    if (signal.aborted) return
    status = '在隔离环境中检查预览'
    messages()
    const v = {
      prompt,
      plan,
      ...result,
      parent: current.selected,
      state: structuredClone(before?.state),
      time: Date.now(),
    }
    try {
      await check(v, signal)
    } catch (e) {
      if (mode !== 'ai' || signal.aborted) throw e
      status = '启动失败，尝试修复'
      messages()
      v.html = (await request(prompt, v.html, signal, e.message)).html
      if (signal.aborted) return
      await check(v, signal)
      v.plan += '\n已自动修复启动错误。'
    }
    if (signal.aborted) return
    if (!before) {
      projects.unshift(current)
      if (v.spec) current.name = examples[v.spec.index][1]
    }
    current.selected = current.versions.push(v) - 1
    current.updated = Date.now()
    store(current)
    draft = ''
    tab = 'preview'
    $('.crumb').textContent = current.name
    document.body.classList.remove('chat')
  } catch (e) {
    if (signal.aborted) return
    failure = e.message
    toast(failure)
    dispose()
    if (!before) $('.stage').innerHTML = '<div class="placeholder">请修改需求后重试</div>'
  } finally {
    if (controller.signal === signal && $('.workspace')) {
      busy = false
      messages()
      input()
      if (failure || signal.aborted) preview()
      else {
        $('.stage iframe')?.classList.remove('checking')
        view()
      }
    }
  }
}
function download() {
  if (!active()) return
  const a = document.createElement('a')
  const bridge =
    '<script>window.loom={load:()=>JSON.parse(localStorage.getItem("loom-' +
    current.id +
    '")||"null"),save:s=>localStorage.setItem("loom-' +
    current.id +
    '",JSON.stringify(s))}</script>'
  a.href = URL.createObjectURL(
    new Blob(['<!doctype html>' + bridge + active().html.replace(/<!doctype html>/i, '')], {
      type: 'text/html;charset=utf-8',
    }),
  )
  a.download = 'loom-v' + (current.selected + 1) + '.html'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
document.addEventListener('submit', (e) => {
  e.preventDefault()
  build($('textarea').value.trim())
})
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'TEXTAREA' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    e.target.form.requestSubmit()
  }
})
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]')
  if (!b) return
  const [a, id] = b.dataset.a.split(':')
  if (a === 'cancel') {
    controller.abort()
    if (!active()) {
      history.replaceState(null, '', location.pathname)
      route()
    }
    return
  }
  if (busy && a !== 'switch') return toast('请先停止生成或等待完成')
  dialog.close()
  if (a === 'home' || a === 'projects') {
    draft = ''
    mode = config.enabled ? 'ai' : 'offline'
    const hash = a === 'projects' ? '#projects' : ''
    if (location.hash === hash) route()
    else location.hash = hash
    return
  }
  if (a === 'about')
    modal(
      '本地工作区',
      '<p>无需注册。项目、版本和应用数据仅保存在当前浏览器。清除站点数据会移除这些记录。</p><p>离线模板在本地运行。启用 AI 后，需求、当前源码与启动错误将发送至配置的模型服务。请勿输入敏感信息。</p>' +
        btn('projects', 'FolderOpen', '查看我的项目', 'dark'),
    )
  if (a === 'model') {
    modal(
      '生成方式',
      '<div class="list">' +
        btn(
          'mode:offline',
          'LayoutGrid',
          '离线体验 · 记账 / 番茄钟 / 看板',
          mode === 'offline' ? 'active' : '',
        ) +
        btn(
          'mode:ai',
          'Sparkles',
          config.enabled ? esc(config.model) : 'AI 生成 · 未配置',
          mode === 'ai' ? 'active' : '',
        ) +
        '</div><p>' +
        (config.enabled
          ? 'AI 模式支持自由描述应用和多轮修改。'
          : '在服务端设置 OPENAI_API_KEY、OPENAI_BASE_URL 和 OPENAI_MODEL 后重启，即可开启自由生成。离线模式按关键词选择模板，不调用模型。') +
        '</p>',
    )
  }
  if (a === 'mode') {
    if (id === 'ai' && !config.enabled) return toast('请先在服务端配置模型')
    if (id === 'offline' && active() && !active().spec) return toast('请从首页新建离线项目')
    mode = id
    draft = $('textarea').value
    if (current) input()
    else $('.composer').outerHTML = composer()
  }
  if (a === 'example') {
    mode = 'offline'
    build(examples[id][2])
  }
  if (a === 'open') location.hash = id
  if (a === 'delete')
    modal(
      '删除这个项目？',
      '<p>同时删除全部历史版本和应用数据，无法撤销。</p>' +
        btn('remove:' + id, 'Trash2', '确认删除', 'primary'),
    )
  if (a === 'remove') {
    const p = projects.find((p) => p.id === id)
    store(p, true)
    projects = projects.filter((item) => item !== p)
    home(true)
  }
  if (a === 'switch') document.body.classList.toggle('chat')
  if (a === 'chip') build(b.textContent)
  if (a === 'retry') build($('textarea').value || draft)
  if (a === 'download') download()
  if (a === 'history')
    modal(
      '版本记录',
      '<p>选择版本即可切换，已有版本都会保留。</p><div class="list">' +
        current.versions
          .map((v, i) =>
            btn(
              'restore:' + i,
              'History',
              'V' + (i + 1) + ' · ' + date(v.time) + '　' + esc(v.prompt.slice(0, 32)),
              i === current.selected ? 'active' : '',
            ),
          )
          .reverse()
          .join('') +
        '</div>',
    )
  if (a === 'restore') {
    current.selected = +id
    store(current)
    failure = ''
    draft = ''
    mode = active().spec ? 'offline' : 'ai'
    tab = 'preview'
    messages()
    input()
    preview()
    document.body.classList.remove('chat')
  }
  if (a === 'mobile' || a === 'desktop') {
    mobile = a === 'mobile'
    tab = 'preview'
    view()
  }
  if (a === 'preview' || a === 'code') {
    tab = a
    view()
  }
  if (a === 'refresh') preview()
})
init()
