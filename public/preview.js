// Each navigation gets a new nonce. Accept messages only from the current opaque iframe.
export function mount(stage, source, state, onSave, onFailure, onReady) {
  const frame = document.createElement('iframe')
  frame.title = '应用预览'
  frame.sandbox = 'allow-scripts allow-forms'
  frame.referrerPolicy = 'no-referrer'
  const nonce = crypto.randomUUID()
  const policy =
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; base-uri 'none'; form-action 'none'"
  const setup = `<meta http-equiv="Content-Security-Policy" content="${policy}"><script>
    (()=>{
      const send=(kind,value)=>parent.postMessage({nonce:'${nonce}',kind,value},'*')
      let state=${JSON.stringify(state ?? null).replaceAll('<', '\\u003c')}
      window.loom={load:()=>state,save:value=>{state=value;send('save',value)}}
      addEventListener('error',e=>send('error',String(e.message)))
      addEventListener('unhandledrejection',e=>send('error',String(e.reason)))
      addEventListener('DOMContentLoaded',()=>setTimeout(()=>{
        if(!document.body?.childElementCount&&!document.body?.innerText.trim())send('error','页面内容为空')
        else send('ready')
      }))
    })()
  </script>`
  let failed = false,
    ready = false
  function listener(e) {
    if (e.source !== frame.contentWindow || e.data?.nonce !== nonce || failed) return
    const { kind, value } = e.data
    if (kind === 'error') {
      failed = true
      onFailure(String(value).slice(0, 500))
    }
    if (kind === 'ready' && !ready) {
      ready = true
      onReady()
    }
    if (kind === 'save') onSave(value)
  }
  window.addEventListener('message', listener)
  frame.srcdoc = '<!doctype html>' + setup + source.replace(/<!doctype html>/i, '')
  stage.replaceChildren(frame)
  const timer = setTimeout(() => {
    if (!ready && !failed) {
      failed = true
      onFailure('预览启动超时')
    }
  }, 12000)
  return () => {
    clearTimeout(timer)
    window.removeEventListener('message', listener)
    frame.remove()
  }
}
