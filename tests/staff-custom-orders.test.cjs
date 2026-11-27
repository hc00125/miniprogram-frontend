const {test}=require('node:test'),assert=require('node:assert/strict')
const {harness,customOrder,deferred,tick}=require('./staff-custom-harness.cjs')

test('SC-M01 boss API never reconciles staff payment and preserves the custom name over legacy aliases',async()=>{
  const dto=customOrder({status:'待支付',paid:false,package_name_raw:'不得盖回模板'})
  const h=harness({request:async()=>dto}),api=h.load('src/api/boss.ts')
  const actual=await api.getOrder('SC-fixture')
  assert.equal(h.calls.filter(x=>x.reconcile).length,0)
  assert.equal(actual.package_name,dto.service_name)
  assert.equal(actual.package_name_raw,dto.service_name)
  assert.equal(actual.purchased_hours,2);assert.equal(actual.total_booked_hours,5)
})

test('SC-M02 original offline detail renders immutable purchase, current totals, raw custom content and the actual invite roster',async t=>{
  const dto=customOrder({package_name:'旧模板',fulfillment_mode:'targeted',receipt_note:'私有收款说明',commission_rate:'33.33'})
  const h=harness({request:async()=>dto}),p=h.page('src/pages/client/history-order/index.vue');t.after(()=>p.dispose())
  h.hooks.load[0]({orderNo:dto.order_no});await h.hooks.show[0]()
  for(const value of ['本单双人训练','规格：保留本单要求','指定陪玩：这是服务原文','原购时长','2小时','当前有效时长','3小时','累计服务时长','5小时','原购金额','¥100.00','原购单价','¥50.00/小时','续单金额','¥150.00','甲','乙','待接受','已接受','线下已收款'])assert.ok(p.text().includes(value),value+' missing: '+p.text())
  assert.doesNotMatch(p.text(),/旧模板|私有收款说明|33.33|已扣钻|微信支付成功/)
  assert.deepEqual(h.calls.filter(x=>x.method).map(x=>[x.method,x.url]),[['get','/boss/order/SC-fixture']])
})

test('SC-M03 per-order cancelled offline detail never invents an hour or erases actual receipt status',async t=>{
  let dto=customOrder({billing_unit:'order',purchased_hours:null,booked_hours:1,total_booked_hours:1,renewal_count:0,status:'已取消'})
  const h=harness({request:async()=>dto}),p=h.page('src/pages/client/history-order/index.vue');t.after(()=>p.dispose())
  h.hooks.load[0]({orderNo:dto.order_no});await h.hooks.show[0]()
  assert.match(p.text(),/按单服务/);assert.match(p.text(),/¥50.00\/单/);assert.match(p.text(),/线下已收款/);assert.doesNotMatch(p.text(),/小时|已退款|已扣钻/)
  dto={...dto,paid:false};await p.byClass('primary')[0].props.onTap()
  assert.match(p.text(),/收款状态待核实/);assert.doesNotMatch(p.text(),/线下已收款/)
})

test('SC-M04 original boss order center uses yuan and offline details even for an inconsistent payment-stage DTO',async t=>{
  const dto=customOrder({package_name:'旧模板',status:'待支付',paid:false})
  const h=harness({request:async()=>[dto]}),p=h.page('src/pages/boss/query/index.vue');t.after(()=>p.dispose())
  h.hooks.show[0]();await tick()
  assert.match(p.text(),/本单双人训练/);assert.match(p.text(),/规格：保留本单要求/);assert.match(p.text(),/2小时/)
  assert.match(p.text(),/收款状态待核实/);assert.match(p.text(),/续单 ¥150.00/)
  assert.doesNotMatch(p.text(),/线下已收款|去支付|含续单 💎|旧模板|420.01/)
  p.byClass('order-card')[0].props.onTap();assert.deepEqual(h.calls.at(-1),{nav:'go',args:['/pages/client/history-order/index',{orderNo:dto.order_no}]})
  const action=p.byClass('order-actions')[0].children.at(-1);action.props.onTap({stopPropagation(){}});assert.equal(h.calls.at(-1).args[0],'/pages/client/history-order/index')
})

test('SC-M05 waiting direct-entry redirects staff before legacy designation reads, cancellation or polling can act',async t=>{
  const dto=customOrder({status:'已取消'}),h=harness({request:async()=>dto}),p=h.page('src/pages/boss/waiting/index.vue');t.after(()=>p.dispose())
  h.hooks.load[0]({orderNo:dto.order_no});for(const f of h.hooks.mounted)await f();await tick()
  assert.deepEqual(h.calls.filter(x=>x.nav),[{nav:'replace',args:['/pages/client/history-order/index',{orderNo:dto.order_no}]}])
  assert.deepEqual(h.calls.filter(x=>x.method).map(x=>x.url),['/boss/order/SC-fixture'])
  assert.equal(h.timers.size,0);assert.doesNotMatch(p.text(),/退回到钱包|去付款|组建队伍/)
})

test('SC-M06 in-progress direct-entry redirects staff without exposing diamond renewal or payment routes',async t=>{
  const dto=customOrder({status:'进行中',can_renew:true}),h=harness({request:async()=>dto}),p=h.page('src/pages/boss/in-progress/index.vue');t.after(()=>p.dispose())
  h.hooks.load[0]({orderNo:dto.order_no});for(const f of h.hooks.mounted)await f();await tick()
  assert.deepEqual(h.calls.filter(x=>x.nav),[{nav:'replace',args:['/pages/client/history-order/index',{orderNo:dto.order_no}]}])
  assert.equal(h.timers.size,0);assert.doesNotMatch(p.text(),/钻石|立即续单|去支付/)
  assert.equal(h.calls.filter(x=>x.method==='post').length,0)
})

test('SC-M07 payment direct-entry classifies staff before wallet reads, virtual restore, ratings and payment timers',async t=>{
  const dto=customOrder({status:'待支付',paid:false,payment_phase:'open',payment_remaining_seconds:600,checkout:{contract_version:'surcharge-v2',surcharge:{amount_diamonds:10}}})
  const pending={orderNo:dto.order_no,paymentNo:'old-unresolved',createdAt:1},h=harness({storage:{virtual_payment_confirmation_pending:pending},request:async()=>dto}),p=h.page('src/pages/boss/payment/index.vue');t.after(()=>p.dispose())
  h.hooks.load[0]({orderNo:dto.order_no});for(const f of h.hooks.show)await f()
  assert.deepEqual(h.calls.filter(x=>x.nav),[{nav:'replace',args:['/pages/client/history-order/index',{orderNo:dto.order_no}]}])
  assert.deepEqual(h.calls.filter(x=>x.method).map(x=>x.url),['/boss/order/SC-fixture'])
  assert.equal(h.calls.filter(x=>x.reconcile).length,0);assert.equal(h.timers.size,0)
  assert.deepEqual(h.storage.virtual_payment_confirmation_pending,pending);assert.doesNotMatch(p.text(),/钻石|微信即时支付|去支付/)
})

for(const page of ['waiting','in-progress','payment'])test(`SC-M08-${page} late offline read cannot redirect or restart work after hide or same-token re-login`,async t=>{
  for(const transition of ['hide','relogin']){
    const pending=deferred(),h=harness({request:()=>pending.promise}),p=h.page(`src/pages/boss/${page}/index.vue`);t.after(()=>p.dispose())
    h.hooks.load[0]({orderNo:'SC-fixture'})
    const work=page==='payment'?h.hooks.show[0]():Promise.all(h.hooks.mounted.map(f=>f()))
    await tick()
    if(transition==='hide')h.hooks.hide.forEach(f=>f());else h.uni.$emit('auth-session-changed')
    pending.resolve(customOrder());await work;await tick()
    assert.equal(h.calls.filter(x=>x.nav).length,0,page+' '+transition)
    assert.equal(h.timers.size,0,page+' '+transition+' no polling restart')
    assert.doesNotMatch(p.text(),/本单双人训练/)
  }
})

test('SC-M09 public custom cards show server yuan, service quantity and only my estimated fish while grabbing as myself',async t=>{
  for(const unit of ['hour','order']){
    const dto=customOrder({billing_unit:unit,can_grab:true,target_players:[],receipt_note:'内部凭据',commission_rate:'33.33'})
    const h=harness({request:async(method,url)=>url==='/player/me'?{id:9,is_online:true}:url==='/boss/player-types'?[]:url==='/player/available-orders'?[dto]:url==='/player/designation-invitations'?[]:{message:''}})
    const p=h.page('src/pages/player/grab/index.vue');t.after(()=>p.dispose());for(const f of h.hooks.mounted)await f()
    const card=p.byClass('order-card')[0],text=()=>p.text()
    for(const v of ['本单双人训练','规格：保留本单要求','指定陪玩：这是服务原文','¥100.00','线下已收款','本人预计收入','420.01','鱼干',unit==='hour'?'2小时':'按单服务'])assert.ok(text().includes(v),v+' missing: '+text())
    assert.doesNotMatch(text(),/内部凭据|33.33/);assert.ok(card)
    await p.byClass('grab-btn')[0].props.onTap()
    assert.deepEqual(h.calls.filter(x=>x.method==='post'),[{method:'post',url:'/player/grab',data:{order_no:dto.order_no,player_id:9}}])
  }
})

test('SC-M10 multi-target invitation preserves the full roster and per-order yuan and enforces can_accept before any submit',async t=>{
  let dto=customOrder({fulfillment_mode:'targeted',billing_unit:'order',designation_id:7,designation_expires_at:'2099-01-01',can_accept_designation:false,permission_block_reason:'当前接单资格不可用',target_players:[{id:9,name:'甲',status:'pending'},{id:10,name:'乙',status:'accepted'},{id:11,name:'丙',status:'pending'}],required_players:3})
  const h=harness({request:async(method,url)=>url==='/player/me'?{id:9,is_online:true}:url==='/boss/player-types'||url==='/player/available-orders'?[]:url==='/player/designation-invitations'?[dto]:{message:''}}),p=h.page('src/pages/player/grab/index.vue');t.after(()=>p.dispose());for(const f of h.hooks.mounted)await f()
  for(const v of ['指定服务 · 3人','甲','乙','丙','待接受','已接受','¥100.00','按单服务','420.01','当前接单资格不可用','规格：保留本单要求'])assert.ok(p.text().includes(v),v+' missing: '+p.text())
  assert.doesNotMatch(p.text(),/仅本人|订单钻石|1小时/)
  const old=p.byClass('accept-btn')[0];assert.equal(old.props.disabled,true);await old.props.onTap();assert.equal(h.calls.filter(x=>x.method==='post').length,0)
  dto={...dto,can_accept_designation:true,permission_block_reason:''};await p.byClass('refresh-btn')[0].props.onTap();await p.byClass('accept-btn')[0].props.onTap()
  assert.deepEqual(h.calls.filter(x=>x.method==='post').map(x=>x.url),['/player/order/SC-fixture/designation/accept'])
  assert.match(h.calls.find(x=>x.confirm).confirm[0],/本人接受|接受本人/);assert.doesNotMatch(h.calls.find(x=>x.confirm).confirm[0],/确认后即可开始服务/)
})

test('SC-M11 my-orders keeps offline yuan, per-order content, own fish and original detail navigation without renewal child cards',async t=>{
  const dto=customOrder({billing_unit:'order',status:'待支付',estimated_income_fish:'0.00'}),child={...dto,order_no:'hidden-renewal',order_type:'renewal'}
  const h=harness({request:async(method,url)=>url==='/player/my-orders'?[dto,child]:url==='/player/ratings/me'?{results:[],summary:{average_rating:0,rating_count:0,total_orders:0}}:{enabled:false}}),p=h.page('src/pages/player/my-orders/index.vue');t.after(()=>p.dispose());for(const f of h.hooks.mounted)await f()
  for(const v of ['本单双人训练','按单服务','¥100.00','线下已收款','本人预计收入','0.00','鱼干','规格：保留本单要求'])assert.ok(p.text().includes(v),v+' missing: '+p.text())
  assert.doesNotMatch(p.text(),/等待老板付款|订单钻石|hidden-renewal/);assert.equal(p.byClass('order-card').length,1)
  p.byClass('order-card')[0].props.onTap();assert.deepEqual(h.calls.at(-1),{nav:'go',args:['/pages/player/order-detail/index',{orderNo:dto.order_no}]})
})

test('SC-M12 player detail reads offline frozen facts and performs room-entry, start and complete only via my existing APIs',async t=>{
  let dto=customOrder({status:'待开打',kook_room_number:'STAFF-room',fulfillment_mode:'targeted',renewals:[{order_no:'R1',paid:true,total_amount:'150.00',booked_hours:2,renewal_index:1}],receipt_note:'内部凭据',commission_rate:'33.33',settlement_preview:{net_fish:'99999'}})
  const h=harness({request:async(method,url)=>{
    if(method==='get')return dto
    if(url.endsWith('/room-entry/confirm')){dto={...dto,players:[{...dto.players[0],room_join_status:'confirmed',can_confirm_room_join:false}]};return {message:'已确认进入'}}
    if(url==='/player/start-timer')dto={...dto,status:'进行中',timer_started_at:'2026-11-03T10:00:00Z'}
    if(url==='/player/complete')dto={...dto,status:'已完成'}
    return {}
  }}),p=h.page('src/pages/player/order-detail/index.vue');t.after(()=>p.dispose());h.hooks.load[0]({orderNo:dto.order_no});for(const f of h.hooks.mounted)await f()
  for(const v of ['本单双人训练','规格：保留本单要求','线下已收款','¥100.00','5小时','420.01','鱼干','乙','待接受','¥150.00'])assert.ok(p.text().includes(v),v+' missing: '+p.text())
  assert.doesNotMatch(p.text(),/💎|主订单钻石|内部凭据|33.33|99999/)
  assert.ok(p.byClass('room-entry-btn')[0]);assert.equal(h.calls.filter(x=>x.method==='post').length,0,'staff room data never auto-confirms arrival or starts play')
  await p.byClass('room-entry-btn')[0].props.onTap()
  await p.tree().find(n=>n.type==='button'&&n.children==='确认开打').props.onTap()
  await p.tree().find(n=>n.type==='button'&&n.children==='完成').props.onTap()
  const writes=h.calls.filter(x=>x.method==='post');assert.deepEqual(writes.map(x=>x.url),['/player/order/SC-fixture/room-entry/confirm','/player/start-timer','/player/complete'])
  assert.deepEqual(writes[1].data,{order_no:dto.order_no,player_id:9});assert.deepEqual(writes[2].data,{order_no:dto.order_no,player_id:9})
})

test('SC-M13 per-order completion confirms delivery requirements rather than a placeholder hour or hourly renewal',async t=>{
  const dto=customOrder({billing_unit:'order',purchased_hours:null,booked_hours:1,total_booked_hours:1,status:'进行中',kook_room_number:'room',timer_started_at:'2026-11-03T10:00:00Z'})
  const h=harness({request:async()=>dto,confirm:()=>false}),p=h.page('src/pages/player/order-detail/index.vue');t.after(()=>p.dispose());h.hooks.load[0]({orderNo:dto.order_no});for(const f of h.hooks.mounted)await f()
  assert.match(p.text(),/按单服务/);assert.doesNotMatch(p.text(),/1小时|原时长|续单时长/)
  await p.tree().find(n=>n.type==='button'&&n.children==='完成').props.onTap()
  const prompt=h.calls.find(x=>x.confirm).confirm[0];assert.match(prompt,/按单|完成要求/);assert.match(prompt,/规格：保留本单要求/);assert.doesNotMatch(prompt,/累计服务时长|1小时/)
  assert.equal(h.calls.filter(x=>x.method==='post').length,0)
})

test('SC-M14 refreshed invitation eligibility and account generation win over an older confirmation dialog',async t=>{
  for(const transition of ['revoked','relogin']){
    const dialog=deferred();let allowed=true
    const h=harness({confirm:()=>dialog.promise,request:async(method,url)=>url==='/player/me'?{id:9,is_online:true}:url==='/boss/player-types'||url==='/player/available-orders'?[]:url==='/player/designation-invitations'?[customOrder({can_accept_designation:allowed,designation_id:7,fulfillment_mode:'targeted',designation_expires_at:'2099-01-01'})]:{}}),p=h.page('src/pages/player/grab/index.vue');t.after(()=>p.dispose());for(const f of h.hooks.mounted)await f()
    const work=p.byClass('accept-btn')[0].props.onTap();await tick()
    if(transition==='revoked'){allowed=false;await p.byClass('refresh-btn')[0].props.onTap()}else h.uni.$emit('auth-session-changed')
    dialog.resolve(true);await work
    assert.equal(h.calls.filter(x=>x.method==='post').length,0,transition+' cannot submit an old invitation')
  }
})

test('SC-M15 an invited but not accepted player cannot edit room, start or finish another member service',async t=>{
  for(const status of ['待开打','进行中']){
    const dto=customOrder({status,players:[{id:10,name:'乙'}],timer_started_at:'2026-11-03T10:00:00Z',kook_room_number:'room'})
    const h=harness({request:async()=>dto}),p=h.page('src/pages/player/order-detail/index.vue');t.after(()=>p.dispose());h.hooks.load[0]({orderNo:dto.order_no});for(const f of h.hooks.mounted)await f()
    assert.equal(p.byClass('save-room-btn').length,0)
    assert.equal(p.tree().filter(n=>n.type==='button'&&['确认开打','完成','暂停','继续'].includes(n.children)).length,0)
    assert.equal(h.calls.filter(x=>x.method==='post').length,0)
  }
})

test('SC-M16 paid offline waiting detail never asks the player to wait for another online payment',async t=>{
  for(const status of ['待接单','待支付']){
    const dto=customOrder({status}),h=harness({request:async()=>dto}),p=h.page('src/pages/player/order-detail/index.vue');t.after(()=>p.dispose());h.hooks.load[0]({orderNo:dto.order_no});for(const f of h.hooks.mounted)await f()
    assert.match(p.text(),/线下已收款/);assert.doesNotMatch(p.text(),/等待老板付款|等待付款|微信支付结果|老板有10分钟/)
  }
})

for(const page of ['waiting','in-progress'])test(`SC-M17-${page} an old online action dialog cannot mutate a newly classified offline order`,async t=>{
  let dto=customOrder({source:'self',payment_method:'balance',content_mode:'catalog',can_renew:true,status:page==='waiting'?'待接单':'进行中'})
  const dialog=deferred(),h=harness({confirm:()=>dialog.promise,request:async(method,url)=>url.endsWith('/designations')?{results:[]}:dto}),p=h.page(`src/pages/boss/${page}/index.vue`);t.after(()=>p.dispose());h.hooks.load[0]({orderNo:dto.order_no});for(const f of h.hooks.mounted)await f();await tick()
  const work=p.byClass(page==='waiting'?'danger-btn':'renewal-btn')[0].props.onTap();await tick()
  dto=customOrder();await p.byClass('primary-btn').find(n=>typeof n.props.onTap==='function').props.onTap();await tick()
  dialog.resolve(true);await work
  assert.equal(h.calls.filter(x=>x.method==='post').length,0)
})
