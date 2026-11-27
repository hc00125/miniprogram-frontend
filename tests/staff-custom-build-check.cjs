// Executes actual compressed page/API/request/helper JS and WXML. No live I/O.
// Vue vendor/platform primitives are simulated; business modules are NOT replaced.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto'),vue=require('vue')
const {baseParse}=require('@vue/compiler-dom'),{customOrder}=require('./staff-custom-harness.cjs')
const dist=path.resolve(__dirname,'../dist/build/mp-weixin'),plain=v=>JSON.parse(JSON.stringify(v)),tick=()=>new Promise(setImmediate)
function fixture(page,respond) {
 const hooks=Object.fromEntries(['load','show','hide','unload','mounted','unmounted'].map(k=>[k,[]])),events={},cache=new Map(),requests=[],routes=[],timers=new Map(),feedback=[],dialogs=[]
 const player={id:9,name:'甲',is_online:true,type_name:'测试档位'},storage={token:'compiled-synthetic-session',player,client_profile:{id:1,nickname:'合成老板',player_status:'approved',player},player_online_status:'1'}
 let component,draw,timerId=0
 const schedule=(callback,delay)=>{const id=++timerId;timers.set(id,{callback,delay});return id}
 const uni={
  getStorageSync:k=>storage[k]||'',setStorageSync:(k,v)=>{storage[k]=v},removeStorageSync:k=>{delete storage[k]},
  $on:(k,f)=>{(events[k]||=[]).push(f)},$off:(k,f)=>{events[k]=(events[k]||[]).filter(x=>x!==f)},$emit:k=>(events[k]||[]).forEach(f=>f()),
  getDeviceInfo:()=>({platform:'android'}),getSystemInfoSync:()=>({platform:'android',system:'Android'}),
  showToast:o=>feedback.push(o.title),showModal:o=>{dialogs.push(o.content);o.success({confirm:true})},setClipboardData(){},
  navigateTo:o=>routes.push(['navigateTo',o.url]),redirectTo:o=>routes.push(['redirectTo',o.url]),reLaunch:o=>routes.push(['reLaunch',o.url]),switchTab:o=>routes.push(['switchTab',o.url]),
  env:{USER_DATA_PATH:'/synthetic-wechat'},createInnerAudioContext:()=>({onError(){},onCanplay(){},onEnded(){},play(){},stop(){},destroy(){}}),vibrateShort(){},getFileSystemManager:()=>({access:o=>o.success(),writeFile:o=>o.success()}),
  request:o=>{
   const url=new URL(o.url).pathname.replace(/^\/api/,'');requests.push({method:o.method,url,data:plain(o.data||{})})
   let result
   if(url==='/player/apply/status')result={player_status:'approved',player,application:null}
   else if(url==='/player/me')result=player
   else if(url==='/boss/player-types')result=[]
   else if(url==='/cart/count')result={count:0}
   else if(url==='/player/ratings/me')result={results:[],summary:{average_rating:0,rating_count:0,total_orders:0}}
   else if(url==='/player/order-notice-config')result={enabled:false,available_count:0}
   else result=respond(o.method,url,o.data)
   Promise.resolve(result).then(data=>o.success({statusCode:200,data:plain(data)}),error=>o.fail({errMsg:error.message}))
  }
 }
 const vendor={...vue,index:uni,wx$1:uni,e:Object.assign,f:(items,callback)=>Array.from(items||[],(item,index)=>callback(item,index,index)),o:f=>f,t:vue.toDisplayString,n:vue.normalizeClass,p:v=>v,s:v=>v,_export_sfc:v=>v,
  onLoad:f=>hooks.load.push(f),onShow:f=>hooks.show.push(f),onHide:f=>hooks.hide.push(f),onUnload:f=>hooks.unload.push(f),onMounted:f=>hooks.mounted.push(f),onUnmounted:f=>hooks.unmounted.push(f)}
 function load(file){file=path.resolve(file);assert.ok(file.startsWith(dist+path.sep));if(file===path.join(dist,'common/vendor.js'))return vendor;if(cache.has(file))return cache.get(file);const mod={exports:{}};cache.set(file,mod.exports)
  vm.runInNewContext(fs.readFileSync(file,'utf8'),{module:mod,exports:mod.exports,require:id=>load(path.resolve(path.dirname(file),id)),wx:{createPage:C=>{component=C},env:{USER_DATA_PATH:'/synthetic-wechat'}},getCurrentPages:()=>[],console,setInterval:schedule,setTimeout:schedule,clearInterval:id=>timers.delete(id),clearTimeout:id=>timers.delete(id)},{filename:file});cache.set(file,mod.exports);return mod.exports}
 load(path.join(dist,`pages/${page}/index.js`));assert.ok(component?.setup,'wx.createPage setup registered')
 const scope=vue.effectScope();draw=scope.run(()=>component.setup({},{expose(){}}))
 const xml=fs.readFileSync(path.join(dist,`pages/${page}/index.wxml`),'utf8'),ast=baseParse(xml)
 const evaluate=(expression,context)=>new Function('s',`with(s){return (${expression})}`)(new Proxy(context,{has:()=>true,get:(o,k)=>k===Symbol.unscopables?undefined:o[k]}))
 const dynamic=(value,context)=>String(value||'').replace(/\{\{([\s\S]*?)\}\}/g,(_,exp)=>{const v=evaluate(exp,context);return v==null?'':Array.isArray(v)?v.filter(Boolean).join(' '):String(v)})
 function renderChildren(children,context,out){let chain=false,taken=false
  for(const n of children){if(n.type===2){if(n.content.trim())out.push({tag:'#text',text:n.content,context});continue}if(n.type===5){out.push({tag:'#text',text:String(evaluate(n.content.content,context)??''),context});continue}if(n.type!==1)continue
   const props=Object.fromEntries(n.props.map(p=>[p.name,p.value?.content??''])),expr=v=>evaluate(String(v).replace(/^\{\{|\}\}$/g,''),context)
   const contexts=props['wx:for']?Array.from(expr(props['wx:for'])||[],(item,i)=>({...context,[props['wx:for-item']||'item']:item,[props['wx:for-index']||'index']:i})):[context]
   if('wx:if'in props){chain=true;taken=false}else if(!('wx:elif'in props)&&!('wx:else'in props)){chain=false;taken=false}
   for(const ctx of contexts){const test=v=>evaluate(String(v).replace(/^\{\{|\}\}$/g,''),ctx)
    if('wx:if'in props){if(!test(props['wx:if']))continue;taken=true}
    else if('wx:elif'in props){if(!chain||taken||!test(props['wx:elif']))continue;taken=true}
    else if('wx:else'in props){if(!chain||taken)continue;taken=true}
    const attrs=Object.fromEntries(Object.entries(props).map(([k,v])=>[k,dynamic(v,ctx)])),entry={tag:n.tag,attrs,context:ctx,source:n.loc.source}
    out.push(entry);const start=out.length;renderChildren(n.children,ctx,out);entry.text=out.slice(start).filter(child=>child.tag==='#text').map(child=>child.text).join('')
   }
  }
 }
 function tree(){const out=[];renderChildren(ast.children,draw({$appThemeStyle:''},[]),out);return out}
 const text=()=>tree().filter(n=>n.tag==='#text').map(n=>n.text).join(''),byClass=c=>tree().filter(n=>n.attrs?.class?.split(/\s+/).includes(c))
 const tap=async node=>{assert.ok(node,'compiled WXML tap target exists');const key=(node.attrs.bindtap||node.attrs.catchtap);assert.ok(key,'WXML has tap binding');const original=node.source.match(/(?:bindtap|catchtap)="\{\{([^}]+)\}\}"/)?.[1];assert.ok(original);const handler=evaluate(original,node.context);assert.equal(typeof handler,'function');await handler({stopPropagation(){},detail:{}});await flush()}
 async function flush(){for(let i=0;i<8;i++)await tick();await vue.nextTick()}
 async function init(no='SC-fixture'){for(const f of hooks.load)await f({orderNo:no});for(const f of hooks.show)await f();for(const f of hooks.mounted)await f();await flush()}
 function dispose(){hooks.unload.forEach(f=>f());hooks.unmounted.forEach(f=>f());scope.stop()}
 return {init,dispose,tree,text,byClass,tap,requests,routes,timers,storage,hooks,uni,feedback,dialogs,flush,xml}
}
async function verify(){const proofs=[]
 // Original boss list -> original same-order offline detail.
 {const dto=customOrder(),h=fixture('boss/query',(method,url)=>url==='/boss/orders/me'?[dto]:url==='/cart/items'?[]:[]);try{await h.init();assert.match(h.text(),/本单双人训练/);assert.match(h.text(),/续单 ¥150.00/);await h.tap(h.byClass('order-card')[0]);assert.deepEqual(h.routes.at(-1),['navigateTo','/pages/client/history-order/index?orderNo=SC-fixture']);proofs.push({id:'SC-C01',page:'boss/query',requests:h.requests,routes:h.routes})}finally{h.dispose()}}
 for(const unit of ['hour','order']){const h=fixture('client/history-order',()=>customOrder({billing_unit:unit,purchased_hours:unit==='order'?null:2}));try{await h.init();for(const v of ['本单双人训练','规格：保留本单要求','¥100.00','乙','待接受','线下已收款',unit==='hour'?'5小时':'按单服务'])assert.ok(h.text().includes(v),v+' '+h.text());if(unit==='order')assert.doesNotMatch(h.text(),/小时/);await h.tap(h.byClass('primary')[0]);assert.equal(h.requests.length,2);proofs.push({id:'SC-C02-'+unit,page:'client/history-order',requests:h.requests})}finally{h.dispose()}}
 for(const page of ['waiting','in-progress','payment']){const h=fixture('boss/'+page,()=>customOrder({status:'待支付',paid:false,payment_phase:'open',payment_remaining_seconds:600}));try{await h.init();assert.deepEqual(h.routes,[['redirectTo','/pages/client/history-order/index?orderNo=SC-fixture']]);assert.deepEqual(h.requests.map(x=>x.url),['/boss/order/SC-fixture']);assert.equal(h.timers.size,0);assert.doesNotMatch(h.text(),/去支付|钻石|续单/);proofs.push({id:'SC-C03-'+page,page:'boss/'+page,requests:h.requests,routes:h.routes})}finally{h.dispose()}}
 {const dto=customOrder({target_players:[],can_grab:true}),h=fixture('player/grab',(method,url)=>url==='/player/available-orders'?[dto]:url==='/player/designation-invitations'?[]:url==='/player/available-orders-summary'?{message:''}:{});try{await h.init();for(const v of ['本单双人训练','规格：保留本单要求','指定陪玩：这是服务原文','¥100.00','2小时','420.01','鱼干'])assert.ok(h.text().includes(v),v+' '+h.text());await h.tap(h.byClass('grab-btn')[0]);assert.deepEqual(h.requests.filter(x=>x.method==='POST'),[{method:'POST',url:'/player/grab',data:{order_no:dto.order_no,player_id:9}}]);proofs.push({id:'SC-C04',page:'player/grab',requests:h.requests})}finally{h.dispose()}}
 {let allowed=false;const dto=()=>customOrder({billing_unit:'order',fulfillment_mode:'targeted',can_accept_designation:allowed,permission_block_reason:allowed?'':'资格不可用',designation_id:7,designation_expires_at:'2099-01-01'}),h=fixture('player/grab',(method,url)=>url==='/player/available-orders'?[]:url==='/player/designation-invitations'?[dto()]:url==='/player/available-orders-summary'?{message:''}:{});try{await h.init();assert.match(h.text(),/指定服务 · 2人/);assert.match(h.text(),/按单服务/);assert.match(h.text(),/乙/);assert.match(h.text(),/待接受/);assert.equal(h.byClass('accept-btn')[0].attrs.disabled,'true');await h.tap(h.byClass('accept-btn')[0]);assert.equal(h.requests.filter(x=>x.method==='POST').length,0);allowed=true;await h.tap(h.byClass('refresh-btn')[0]);assert.equal(h.byClass('accept-btn')[0].attrs.disabled,'false');await h.tap(h.byClass('accept-btn')[0]);assert.deepEqual(h.requests.filter(x=>x.method==='POST').map(x=>x.url),['/player/order/SC-fixture/designation/accept']);proofs.push({id:'SC-C05',page:'player/grab',requests:h.requests})}finally{h.dispose()}}
 {let dto=customOrder({status:'待开打',kook_room_number:'staff-room',renewal_count:0}),h=fixture('player/order-detail',(method,url)=>{if(method==='POST'){if(url.endsWith('/room-entry/confirm')){dto={...dto,players:[{...dto.players[0],room_join_status:'confirmed',can_confirm_room_join:false}]};return{message:'入房已确认'}}if(url==='/player/start-timer')dto={...dto,status:'进行中',timer_started_at:'2026-11-03T10:00:00Z'};if(url==='/player/complete')dto={...dto,status:'已完成'};return{}}return dto});try{await h.init();for(const v of ['本单双人训练','规格：保留本单要求','¥100.00','420.01','线下已收款'])assert.ok(h.text().includes(v),v);assert.equal(h.requests.filter(x=>x.method==='POST').length,0);await h.tap(h.byClass('room-entry-btn')[0]);const button=copy=>h.tree().find(n=>n.tag==='button'&&n.text===copy);await h.tap(button('确认开打'));await h.tap(button('完成'));assert.deepEqual(h.requests.filter(x=>x.method==='POST').map(x=>x.url),['/player/order/SC-fixture/room-entry/confirm','/player/start-timer','/player/complete']);proofs.push({id:'SC-C06',page:'player/order-detail',requests:h.requests})}finally{h.dispose()}}
 {const dto=customOrder({billing_unit:'order',status:'待支付',estimated_income_fish:'0.00'}),h=fixture('player/my-orders',(method,url)=>url==='/player/my-orders'?[dto,{...dto,order_type:'renewal',order_no:'hidden-renewal'}]:{});try{await h.init();for(const v of ['本单双人训练','按单服务','¥100.00','线下已收款','0.00 鱼干'])assert.ok(h.text().includes(v),v+' '+h.text());assert.doesNotMatch(h.text(),/等待老板付款|hidden-renewal/);await h.tap(h.byClass('order-card')[0]);assert.deepEqual(h.routes.at(-1),['navigateTo','/pages/player/order-detail/index?orderNo=SC-fixture']);proofs.push({id:'SC-C07',page:'player/my-orders',requests:h.requests})}finally{h.dispose()}}
 const pages=['boss/query','client/history-order','player/grab','player/my-orders','player/order-detail','boss/waiting','boss/in-progress','boss/payment'];const artifacts=pages.flatMap(page=>['js','json','wxml','wxss'].map(ext=>`pages/${page}/index.${ext}`)).concat(['api/boss.js','api/player.js','api/history.js','utils/staffCustomOrder.js','utils/request.js']).map(file=>({path:file,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(dist,file))).digest('hex')}))
 return {status:'passed',unique_check_ids:proofs.map(x=>x.id),checks:proofs,artifacts,live_requests:0,backend_integration:false,device_test:false,business_modules:'actual compiled page/API/request/helper modules',simulated_boundary:'Vue vendor/platform primitives and synthetic uni transport, timers, storage, dialogs; WXML evaluation is a test renderer, not WeChat runtime'}
}
if(require.main===module)verify().then(result=>{console.log(JSON.stringify(result,null,2))}).catch(error=>{console.error(error);process.exitCode=1})
module.exports={verify,fixture}
