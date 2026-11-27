const fs = require('node:fs'), path = require('node:path'), ts = require('typescript'), vue = require('vue')
const { parse, compileScript } = require('@vue/compiler-sfc')
const root = path.join(__dirname, '..')
const tick = () => new Promise(setImmediate)
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b }); return { promise, resolve, reject } }
function harness(options = {}) {
  const hooks = Object.fromEntries(['load','show','hide','unload','mounted','unmounted'].map(k => [k, []]))
  const storage = { token: 'fixture-session', player: { id: 9, name: '甲' }, client_profile: { id: 1 }, ...options.storage }
  const calls = [], events = {}, timers = new Map(); let timerId = 0
  const uni = { getStorageSync: k => storage[k], setStorageSync: (k,v) => { storage[k]=v }, removeStorageSync: k => { delete storage[k] }, $on: (k,f) => { (events[k] ||= []).push(f) }, $off: (k,f) => { events[k]=(events[k]||[]).filter(x=>x!==f) }, $emit: k => (events[k]||[]).forEach(f=>f()), setClipboardData() {} }
  const schedule = (fn, ms) => { const id=++timerId; timers.set(id,{fn,ms}); return id }
  const boundary = {
    vue: { ...vue, withDirectives: v => v, onMounted: f=>hooks.mounted.push(f), onUnmounted: f=>hooks.unmounted.push(f) },
    '@dcloudio/uni-app': Object.fromEntries(['load','show','hide','unload'].map(k => ['on'+k[0].toUpperCase()+k.slice(1), f=>hooks[k].push(f)])),
    '@/utils/request': { default: Object.fromEntries(['get','post','patch'].map(method => [method, async (url,data) => { calls.push({method,url,data}); return options.request ? options.request(method,url,data) : {} }])) },
    '@/utils/client': { isApprovedPlayer: async()=>true, isPlayerHistoryAvailable: async()=>true, getHistoricalPlayer:()=>storage.player, getClientProfile:()=>storage.client_profile, normalizeAvatarUrl:x=>x||'', getPlayerOnlineStatus:()=>true, setPlayerOnlineStatus() {} },
    '@/utils/feedback': { toast: x=>calls.push({toast:x}), success: x=>calls.push({success:x}), getErrorMessage:(e,f)=>e.message||f, confirm: async(...args)=>{ calls.push({confirm:args}); return options.confirm ? options.confirm(...args) : true } },
    '@/utils/nav': Object.fromEntries(['go','replace','relaunch','navigateToTab','goMain','backToRoute'].map(method=>[method,(...args)=>calls.push({nav:method,args})])),
    '@/utils/orderAlert': { createOrderAlert:()=>({prepare:async()=>{},notify(){},destroy(){}}) },
    '@/utils/shopCart': { getShopCartCount:async()=>0 },
    '@/api/pay': { reconcileVirtualCheckoutByOrder:async no=>{ calls.push({reconcile:no}); return options.reconcile ? options.reconcile(no) : {} } },
    '@/utils/purchaseAvailability': { isIOSDevice:()=>true, getClientPlatform:()=> 'ios' },
    ...options.overrides
  }
  const cache = new Map()
  function load(file) {
    if(cache.has(file)) return cache.get(file)
    const source = fs.readFileSync(path.join(root,file),'utf8'), mod={exports:{}}
    const custom = t=>['view','text','image','scroll-view','input','button','textarea'].includes(t)
    const code = file.endsWith('.vue') ? compileScript(parse(source,{templateParseOptions:{isCustomElement:custom}}).descriptor,{id:'staff-custom',inlineTemplate:true,templateOptions:{compilerOptions:{isCustomElement:custom}}}).content : source
    const js = ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
    new Function('require','module','exports','uni','setInterval','clearInterval','setTimeout','clearTimeout',js)(id=>{
      if(id in boundary)return boundary[id]
      if(id.endsWith('.vue'))return {default:{render(){return null}}}
      if(id.startsWith('@/'))return load('src/'+id.slice(2)+'.ts')
      if(id.startsWith('.'))return load(path.join(path.dirname(file),id+(path.extname(id)?'':'.ts')))
      return require(id)
    },mod,mod.exports,uni,schedule,id=>timers.delete(id),schedule,id=>timers.delete(id))
    cache.set(file,mod.exports);return mod.exports
  }
  function page(file) {
    const C=load(file).default, scope=vue.effectScope(),draw=scope.run(()=>C.setup({}, {expose(){}}))
    const tree=()=>nodes(draw({$appThemeStyle:''},[])), text=()=>tree().filter(n=>typeof n.children==='string').map(n=>n.children).join('|')
    const byClass=cls=>tree().filter(n=>String(n.props?.class||'').split(/\s+/).includes(cls))
    const action=key=>tree().find(n=>n.props?.['data-action']===key)
    return {tree,text,byClass,action,dispose(){hooks.unload.forEach(f=>f());hooks.unmounted.forEach(f=>f());scope.stop()}}
  }
  return {load,page,hooks,storage,calls,events,uni,timers,tick}
}
function nodes(v,out=[]) { if(v&&typeof v==='object'){out.push(v);if(Array.isArray(v.children))v.children.forEach(c=>nodes(c,out))}return out }
const customOrder = (extra={}) => ({ order_no:'SC-fixture', content_mode:'custom', service_name:'本单双人训练', service_content:'规格：保留本单要求\n指定陪玩：这是服务原文', package_name:'本单双人训练', source:'staff', payment_method:'staff_offline', paid:true, billing_unit:'hour', unit_price_yuan:'50.00', purchased_hours:2, purchased_amount_yuan:'100.00', booked_hours:3, total_booked_hours:5, total_amount:'100.00', renewal_total_amount:'150.00', renewal_paid_amount:'150.00', renewal_booked_hours:2, renewal_count:1, required_players:2, current_players:1, status:'待接单', created_at:'2026-11-03T10:00:00Z', players:[{id:9,name:'甲',status:'已接单',room_join_status:'pending',can_confirm_room_join:true}], target_players:[{id:9,name:'甲',status:'accepted'},{id:10,name:'乙',status:'pending'}], estimated_income_fish:'420.01', ...extra })
module.exports={harness,nodes,tick,deferred,customOrder}
