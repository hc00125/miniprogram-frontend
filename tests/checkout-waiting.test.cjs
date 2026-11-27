const test = require('node:test'), assert = require('node:assert/strict'), vue = require('vue')
const { harness, nodes } = require('./commerce-sfc-harness.cjs')
const tick = () => new Promise(setImmediate)
async function waiting(t, checkout = null) {
  const load = [], unload = [], mount = [], nav = [], success = [], toast = []
  const h = harness({
    vue: { ...vue, onMounted: f => mount.push(f), onUnmounted: f => unload.push(f) },
    '@dcloudio/uni-app': { onLoad: f => load.push(f), onShow() {}, onHide() {}, onUnload: f => unload.push(f) },
    '@/api/boss': { getOrder: async () => ({ order_no: 'original-order', status: '待接单', paid: false, checkout_payment: checkout, players: [] }),
      getOrderDesignations: async () => ({ results: [] }), cancelOrder: async () => ({ message: '取消申请已记录，款项正在核实', checkout_payment: { status: 'cancel_pending' } }) },
    '@/components/OrderReplacementCard.vue': { default: { render() { return null } } },
    '@/components/orders/OrderSurchargeHost.vue': { default: { render() { return null } } },
    '@/utils/nav': { replace: (...args) => nav.push(args), relaunch: (...args) => nav.push(args) },
    '@/utils/feedback': { confirm: async () => true, success: s => success.push(s), toast: s => toast.push(s), getErrorMessage: (e, s) => s }
  })
  const scope = vue.effectScope()
  const component = h.load('src/pages/boss/waiting/index.vue').default
  const draw = scope.run(() => component.setup({}, { expose() {} }))
  t.after(() => { unload.forEach(f => f()); scope.stop() })
  load.forEach(f => f({ orderNo: 'original-order' }))
  mount.forEach(f => f())
  for (let i = 0; i < 4; i++) await tick()
  return { nav, success, toast, button: () => nodes(draw({}, [])).find(n => n.type === 'button' && /取消订单/.test(String(n.children))) }
}
test('waiting page sends a pending cancellation to its payment status instead of claiming cancelled', async t => {
  const f = await waiting(t)
  const cancel = f.button(); assert.ok(cancel)
  await cancel.props.onTap()
  assert.equal(f.success.length, 0)
  assert.match(f.toast.at(-1), /取消申请已记录/)
  assert.equal(f.nav.at(-1)[0], '/pages/boss/payment/index')
})
test('waiting page follows an existing order cash confirmation without opening another cashier', async t => {
  const f = await waiting(t, { status: 'confirming', detail: '支付确认中' })
  assert.equal(f.nav.at(-1)?.[0], '/pages/boss/payment/index')
})
