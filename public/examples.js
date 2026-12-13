export const examples = [
  [
    'Pocket',
    '个人记账本',
    '创建一个个人记账本，支持添加收入和支出、分类统计与删除记录。',
    'Wallet',
  ],
  ['Dusk', '山间专注钟', '做一个山景背景的番茄钟，支持专注、休息、暂停和重置。', 'Timer'],
  ['Orbit', '项目看板', '做一个项目任务看板，支持新增任务、切换进度和删除任务。', 'Columns3'],
]

export function offline(prompt, previous) {
  const matches = [
    /记账|账本|收支|收入|支出|预算|理财|财务|expense|budget/i,
    /计时|番茄|专注|倒计时|timer|focus/i,
    /看板|清单|任务|待办|todo|kanban/i,
  ]
  const index = previous?.index ?? matches.findIndex((r) => r.test(prompt))
  if (index < 0)
    throw Error('离线版支持记账、番茄钟和任务看板。请换个需求，或在服务端配置模型后自由生成。')
  const spec = {
    index,
    dark: false,
    color: ['#ff6336', '#ffe1a3', '#40765d'][index],
    minutes: 25,
    ...previous,
  }
  if (/深色|暗色|黑色|夜间|dark/i.test(prompt)) spec.dark = true
  if (/浅色|白色|亮色|light/i.test(prompt)) spec.dark = false
  for (const [key, value] of Object.entries({
    红: '#ed4545',
    绿: '#2c9966',
    蓝: '#477aff',
    橙: '#ff713c',
    紫: '#955cea',
    粉: '#e95699',
  })) {
    if (prompt.includes(key + '色')) spec.color = value
  }
  const title = prompt.match(
    /(?:标题改为|改名为|名字叫|标题为|标题改成|叫做)[「“"]?([^，。！？」”"\n]{1,20})/,
  )
  if (title) spec.title = title[1]
  const duration = prompt.match(/(\d+)\s*分钟/)
  if (index === 1 && duration) spec.minutes = Math.max(1, Math.min(180, +duration[1]))
  if (previous && JSON.stringify(spec) === JSON.stringify(previous))
    throw Error(
      '离线修改支持切换深色或浅色、换主题色、改标题' +
        (index === 1 ? '和调整分钟数' : '') +
        '。其他需求请配置模型。',
    )
  const config = JSON.stringify(spec).replaceAll('<', '\\u003c')
  const html =
    '<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    examples[index][0] +
    '</title><style>' +
    style +
    '</style></head><body><main></main><script>(' +
    runtime.toString() +
    ')(' +
    config +
    ')</script></body></html>'
  return { spec, html }
}

function runtime({ index, dark, color, title, minutes }) {
  const $ = (s) => document.querySelector(s)
  const main = $('main')
  document.body.className = ['wallet', 'focus', 'board'][index] + (dark ? ' dark' : '')
  document.body.style.setProperty('--accent', color)
  const esc = (s) =>
    String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const name = esc(title || ['Pocket', 'Dusk', 'Orbit'][index])
  const store = window.loom
  const data = store?.load() || {}
  const save = () => store?.save(data)
  if (index === 0) {
    data.rows ??= [
      ['午间咖啡', '餐饮', -32],
      ['插画项目', '工作', 6400],
      ['地铁通勤', '交通', -12],
      ['周末采购', '购物', -256],
      ['本月工资', '工作', 12500],
    ]
    const money = (n) =>
      '¥ ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    function render() {
      const rows = data.rows
      const total = rows.reduce((n, r) => n + r[2], 0)
      const income = rows.reduce((n, r) => n + Math.max(0, r[2]), 0)
      const groups = {}
      rows.forEach(([, category, n]) => {
        if (n < 0) groups[category] = (groups[category] || 0) - n
      })
      main.innerHTML = `<header><b><i>◒</i> ${name}</b><button id="add">＋ 记一笔</button></header>
      <section><article><small>总余额</small><h1>${money(total)}</h1><div class="row">收入　${money(income)}　 ·　 支出　${money(income - total)}</div></article>
      <article><strong>支出分布</strong>${
        Object.entries(groups)
          .map(
            ([k, n]) =>
              `<div class="bar">${k}<span style="width:${(n / (income - total)) * 57}%"></span>${money(n)}</div>`,
          )
          .join('') || '<p>暂无支出</p>'
      }</article></section>
      <form hidden><input required maxlength="40" placeholder="备注"><select><option>餐饮</option><option>交通</option><option>购物</option><option>工作</option><option>其他</option></select><select><option>支出</option><option>收入</option></select><input required type="number" min=".01" step=".01" max="99999999" placeholder="金额"><button>保存</button></form>
      <article><strong>近期交易</strong>${rows.map(([label, c, n], i) => `<div class="item">${esc(label)}<small>${c}</small><b style="margin-left:auto;color:${n > 0 ? '#30a278' : 'inherit'}">${n > 0 ? '+' : ''}${money(n)}</b><button class="del" aria-label="删除" data-i="${i}">×</button></div>`).join('')}</article>`
      $('#add').onclick = () => {
        $('form').hidden = !$('form').hidden
        $('input').focus()
      }
      $('form').onsubmit = (e) => {
        e.preventDefault()
        const [label, category, type, amount] = e.target.elements
        rows.unshift([
          label.value,
          category.value,
          (type.selectedIndex ? 1 : -1) * Number(amount.value),
        ])
        save()
        render()
      }
      document.querySelectorAll('.del').forEach(
        (b) =>
          (b.onclick = () => {
            rows.splice(+b.dataset.i, 1)
            save()
            render()
          }),
      )
    }
    render()
  } else if (index === 1) {
    let hills = ''
    for (let j = 0; j < 6; j++) {
      let d = 'M0 600 '
      for (let x = 0; x <= 1000; x += 4) {
        const y =
          300 +
          j * 43 +
          Math.sin(x / 133 + j * 2) * 40 +
          Math.cos(x / 57 + j) * 16 +
          Math.sin(x / 13) * 4 +
          Math.cos(x * 3) * 3
        d += 'L' + x + ' ' + y + ' '
      }
      hills +=
        '<path fill="' +
        ['#b192b3', '#907da8', '#68618e', '#4a507c', '#333b64', '#1e2a4b'][j] +
        '" d="' +
        d +
        'L1000 600Z"/>'
    }
    main.innerHTML = `<svg viewBox="0 0 1000 600" preserveAspectRatio="none"><circle cx="730" cy="228" r="47" fill="#fff0cb"/>${hills}</svg><header><b>☼　${name}</b><span id="count"></span></header><div class="dial"><button id="mode"></button><h1></h1><button id="go"></button> <button id="reset">重置</button></div>`
    let rest = false,
      end = 0,
      left = minutes * 60
    function draw() {
      if (end) {
        left = Math.max(0, Math.ceil((end - Date.now()) / 1000))
        if (!left) {
          if (!rest) {
            data.count = (data.count || 0) + 1
            save()
          }
          end = 0
        }
      }
      $('#count').textContent = '已完成 ' + (data.count || 0) + ' 次专注'
      $('#mode').textContent = rest ? '休息 · 切换专注' : '专注 · 切换休息'
      $('h1').textContent = [Math.floor(left / 60), left % 60]
        .map((n) => String(n).padStart(2, '0'))
        .join(':')
      $('#go').textContent = end ? '暂停' : left ? '开始' : '再来一次'
    }
    function reset() {
      end = 0
      left = rest ? 300 : minutes * 60
      draw()
    }
    $('#go').onclick = () => {
      if (!left) reset()
      end = end ? 0 : Date.now() + left * 1000
      draw()
    }
    $('#mode').onclick = () => {
      rest = !rest
      reset()
    }
    $('#reset').onclick = reset
    draw()
    setInterval(draw, 250)
  } else {
    data.tasks ??= [
      ['整理用户反馈', 0],
      ['规划下周迭代', 0],
      ['设计应用首页', 1],
      ['优化移动端布局', 1],
      ['完成需求调研', 2],
    ]
    const tasks = data.tasks
    function render() {
      main.innerHTML = `<header><b><i>✳</i> ${name}</b><button id="add">＋ 新建任务</button></header><h2>项目看板</h2><form hidden><input placeholder="输入任务名称" maxlength="60" required><button>添加</button></form><div class="cols">${['待处理', '进行中', '已完成'].map((col, k) => `<div><strong><em></em>${col}　${tasks.filter((t) => t[1] === k).length}</strong>${tasks.map(([label, status], i) => (status !== k ? '' : `<article><small>TASK – ${String(i + 1).padStart(2, '0')}</small><p>${esc(label)}</p><button data-next="${i}">${['开始 →', '完成 ✓', '重新打开'][k]}</button><button aria-label="删除" class="del" data-del="${i}">×</button></article>`)).join('')}</div>`).join('')}</div>`
      $('#add').onclick = () => {
        $('form').hidden = !$('form').hidden
        $('input').focus()
      }
      $('form').onsubmit = (e) => {
        e.preventDefault()
        tasks.unshift([$('input').value, 0])
        save()
        render()
      }
      document.querySelectorAll('[data-next]').forEach(
        (b) =>
          (b.onclick = () => {
            const t = tasks[b.dataset.next]
            t[1] = (t[1] + 1) % 3
            save()
            render()
          }),
      )
      document.querySelectorAll('[data-del]').forEach(
        (b) =>
          (b.onclick = () => {
            tasks.splice(+b.dataset.del, 1)
            save()
            render()
          }),
      )
    }
    render()
  }
}

const style = `
*{box-sizing:border-box}body{margin:0;font:16px Arial,"Microsoft YaHei",sans-serif;background:#f7f6f2;color:#232625;--card:white;--line:#0001}main{max-width:1050px;padding:4%;margin:auto}header,.item,.bar,form{display:flex;align-items:center;gap:12px}header{justify-content:space-between;margin-bottom:32px}header b{font-size:26px}i{font-style:normal;color:var(--accent);font-size:32px}button,input,select{border:none;border-radius:10px;padding:12px 17px;font:inherit;max-width:100%}button{background:var(--accent);color:white;font-weight:600;cursor:pointer}button:hover{filter:brightness(.92)}[hidden]{display:none}form{flex-wrap:wrap;margin:18px 0}input{flex:1;min-width:120px}section,.cols{display:grid;grid-template-columns:1.15fr 1fr;gap:18px}article{background:var(--card);padding:24px;border-radius:18px;margin-bottom:18px;overflow-wrap:anywhere}section article:first-child{background:var(--accent);color:white;position:relative;overflow:hidden}section article:first-child:after{content:"";position:absolute;right:-100px;top:-95px;width:230px;height:230px;border:36px solid #fff2;border-radius:50%}small,.row{opacity:.78;font-size:14px}h1{font-size:clamp(28px,5vw,56px);margin:18px 0 32px;letter-spacing:-1.5px}.bar{margin-top:15px;font-size:14px}.bar span{background:var(--accent);height:10px;border-radius:10px}.bar:nth-child(3) span{opacity:.5}.item{padding:14px 0;border-bottom:1px solid var(--line)}.del{padding:3px 6px;float:right;color:inherit;opacity:.55;background:transparent}.board{background:#eaf1ec}.cols{grid-template-columns:repeat(3,1fr)}.cols article{margin-top:18px;padding:20px;border-radius:12px;box-shadow:0 2px 4px #0001}.cols button{font-size:13px;padding:7px 10px}.cols p{font-size:18px;font-weight:bold}.cols small{letter-spacing:1px}em{display:inline-block;background:#e8a145;border-radius:50%;width:10px;height:10px;margin-right:8px}.cols>div:nth-child(2) em{background:#8581df}.cols>div:last-child em{background:var(--accent)}h2{font-size:32px}.dark{background:#191b20;color:white;--card:#292c33;--line:#fff2}.focus{background:linear-gradient(#918eca,#f7bdb5 40%,#ffdbaf 58%,#58518d);color:white}.focus.dark{background:linear-gradient(#161835,#655e90 60%,#392991)}.focus main{min-height:100vh;display:grid;place-items:center}.focus header{position:absolute;top:6%;left:5%;right:5%}.focus svg{position:absolute;inset:0;width:100%;height:100%;z-index:-1}.dial{text-align:center;text-shadow:0 3px 26px #46275740}.dial h1{font-size:min(21vw,24vh);font-weight:500;letter-spacing:-.055em;margin:8px 0 20px;font-variant-numeric:tabular-nums}.focus button{border-radius:30px;background:#ffffff35;border:1px solid #fffa;padding:12px 24px}#go{background:var(--accent);color:#222;border-color:transparent}@media(max-width:650px){section,.cols{grid-template-columns:1fr;gap:0}.item,.row{font-size:12px}.item{gap:5px}article{padding:16px}header b{font-size:20px}.cols>div{margin-bottom:16px}}
`
