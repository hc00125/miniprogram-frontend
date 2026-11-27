const test = require('node:test'), assert = require('node:assert/strict')
const { setup, unpaid, tick } = require('./checkout-confirmation-harness.cjs')

test('returning to a pending checkout queries the original cash and finalizes with a fresh code', async t => {
  const f = await setup(t, { storage: { virtual_payment_confirmation_pending: { version: 2, items: [{ orderNo: 'original-order', paymentNo: 'recharge-original', kind: 'wechat', createdAt: Date.now() }] } } })
  assert.deepEqual(f.calls.post.map(c => c.url), ['/pay/wechat/virtual/query-order/original-order', '/pay/wechat/virtual/finalize/recharge-original'])
  assert.equal(f.calls.login.length, 1)
  assert.equal(f.calls.post[1].data.code, f.calls.login[0])
  assert.equal(f.calls.native.length, 0)
  assert.equal(f.h.storage.virtual_payment_confirmation_pending, undefined)
  assert.match(f.text(), /支付已完成|已支付|支付完成/)
})

test('server confirmation is shown immediately and cancellation stays pending instead of claiming success', async t => {
  let order = { ...unpaid(), checkout_payment: { status: 'confirming', payment_no: 'recharge-original', detail: '支付确认中' } }
  const f = await setup(t, { getOrder: () => order,
    post: async () => ({ found: true, status: 'paying', payment_no: 'recharge-original' }),
    cancel: () => { order = { ...order, checkout_payment: { status: 'cancel_pending', cancel_requested: true, detail: '取消申请已记录，款项正在核实' } }; return { message: '取消申请已记录，款项正在核实', checkout_payment: order.checkout_payment } }
  })
  assert.equal(f.calls.post[0]?.url, '/pay/wechat/virtual/query-order/original-order')
  assert.match(f.text(), /支付确认中/)
  const cancel = f.button(/^取消订单$/)
  assert.ok(cancel, 'confirmation must retain the cancellation action')
  assert.equal(Boolean(cancel.props.disabled), false)
  await cancel.props.onTap()
  assert.equal(f.calls.cancel.length, 1)
  assert.match(f.text(), /取消申请|款项正在核实/)
  assert.equal(f.calls.nav.length, 0)
  assert.equal(f.calls.success.length, 0)
  assert.match(f.calls.toast.at(-1), /取消申请已记录/)
  assert.equal(f.calls.login.length, 0)
})

test('cashier starts with durable confirming state and a cancel callback still completes paid cash', async t => {
  let native, order = unpaid()
  const f = await setup(t, { getOrder: () => order, native: args => { native = args }, post: async url => {
    if (url.endsWith('/create')) return { payment_no: 'recharge-original', checkout_order_no: 'original-order', signData: 'fixture-data', paySig: 'fixture-pay', signature: 'fixture-signature', mode: 'short_series_coin' }
    if (url.includes('/query/')) return { status: 'credited', checkout_order_no: 'original-order', can_finalize: true }
    if (url.includes('/finalize/')) { order = { ...unpaid(), status: '待开打', paid: true }; return { status: 'paid' } }
    throw new Error('unexpected fixture endpoint ' + url)
  } })
  f.button(/^微信即时支付/).props.onTap()
  for (let i = 0; i < 6 && !native; i++) await tick()
  assert.ok(native)
  assert.equal(f.h.storage.virtual_payment_confirmation_pending?.items[0].paymentNo, 'recharge-original')
  assert.match(f.text(), /支付确认中/)
  assert.ok(f.button(/^取消订单$/))
  native.fail({ errCode: -2, errMsg: 'requestVirtualPayment:fail cancel' })
  for (let i = 0; i < 15 && !f.calls.success.length; i++) await tick()
  assert.equal(f.calls.post.filter(c => c.url.includes('/finalize/')).length, 1)
  assert.equal(f.calls.login.length, 2)
  assert.equal(f.calls.post.some(c => c.url.includes('/close/')), false)
  assert.equal(f.h.storage.virtual_payment_confirmation_pending, undefined)
  assert.match(f.text(), /已支付|支付完成/)
})

test('a late cashier return after switching account cannot obtain a new code or finalize', async t => {
  let native
  const f = await setup(t, { native: args => { native = args }, post: async url => {
    if (url.endsWith('/create')) return { payment_no: 'recharge-original', checkout_order_no: 'original-order', signData: 'fixture-data', paySig: 'fixture-pay', signature: 'fixture-signature', mode: 'short_series_coin' }
    return { status: url.includes('/finalize/') ? 'paid' : 'credited', checkout_order_no: 'original-order', can_finalize: true }
  } })
  f.button(/^微信即时支付/).props.onTap()
  for (let i = 0; i < 6 && !native; i++) await tick()
  f.h.storage.token = 'fixture-other-account'
  f.h.events['auth-session-changed']()
  native.fail({ errCode: -2 })
  for (let i = 0; i < 8; i++) await tick()
  assert.equal(f.calls.post.filter(c => c.url.includes('/finalize/')).length, 0)
  assert.equal(f.calls.login.length, 1)
  assert.equal(f.calls.success.length, 0)
})

test('a cancelled response from the previous account cannot navigate the new account', async t => {
  let release
  const response = new Promise(resolve => { release = resolve })
  const f = await setup(t, { cancel: () => response })
  const pending = f.button(/^取消订单$/).props.onTap()
  await tick()
  f.h.storage.token = 'fixture-new-owner'
  f.h.events['auth-session-changed']()
  release({ message: '订单已取消' })
  await pending
  assert.equal(f.calls.success.length, 0)
  assert.equal(f.calls.nav.length, 0)
})
