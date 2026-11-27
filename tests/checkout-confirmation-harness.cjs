const vue = require('vue')
const { harness, nodes } = require('./commerce-sfc-harness.cjs')
const tick = () => new Promise(setImmediate)
const unpaid = () => ({ order_no: 'original-order', paid: false, status: '待支付', payment_phase: 'open', can_start_payment: true, payment_remaining_seconds: 600, total_amount_diamonds: 300 })
async function setup(t, options = {}) {
  const life = { load: [], show: [], hide: [], unload: [] }
  const calls = { post: [], login: [], toast: [], success: [], cancel: [], native: [], nav: [] }
  let currentOrder = options.order || unpaid()
  const pay = {}, virtual = {}
  const h = harness({
    '@dcloudio/uni-app': { onLoad: f => life.load.push(f), onShow: f => life.show.push(f), onHide: f => life.hide.push(f), onUnload: f => life.unload.push(f) },
    '@/components/orders/OrderSurchargeHost.vue': { default: { render() { return null } } },
    '@/utils/purchaseAvailability': { isIOSDevice: () => false, getClientPlatform: () => 'android' },
    '@/utils/request': { default: {
      post: async (url, data) => {
        calls.post.push({ url, data })
        if (options.post) return options.post(url, data)
        if (url.includes('/query-order/')) return { found: true, status: 'credited', checkout_order_no: 'original-order', payment_no: 'recharge-original', can_finalize: true }
        if (url.includes('/finalize/')) { currentOrder = { ...unpaid(), paid: true, status: '待开打' }; return { status: 'paid', order_no: 'original-order' } }
        throw new Error('unexpected fixture POST ' + url)
      },
      get: async () => ({ balance_diamonds: 300 })
    } },
    '@/api/boss': { getOrder: async () => options.getOrder ? options.getOrder() : currentOrder, getOrderRatings: async () => ({ results: [] }),
      cancelOrder: async (...args) => { calls.cancel.push(args); return options.cancel ? options.cancel() : { message: '取消申请已记录，款项正在核实', checkout_payment: { status: 'cancel_pending' } } } },
    '@/api/pay': pay, '@/utils/virtual-payment': virtual,
    '@/utils/nav': { relaunch: (...args) => calls.nav.push(args), replace: (...args) => calls.nav.push(args) },
    '@/utils/feedback': { getErrorMessage: (e, fallback) => e?.detail || e?.message || fallback, confirm: async () => true,
      toast: s => calls.toast.push(s), success: s => calls.success.push(s) }
  })
  h.uni.login = args => { const code = `fixture-code-${calls.login.length + 1}`; calls.login.push(code); args.success({ code }) }
  h.uni.requestVirtualPayment = args => { calls.native.push(args); if (options.native) options.native(args); else args.success({}) }
  h.uni.setStorageSync = (key, value) => { h.storage[key] = structuredClone(value) }
  h.uni.removeStorageSync = key => { delete h.storage[key] }
  if (options.storage) Object.assign(h.storage, structuredClone(options.storage))
  Object.assign(pay, h.load('src/api/pay.ts')); Object.assign(virtual, h.load('src/utils/virtual-payment.ts'))
  const component = h.load('src/pages/boss/payment/index.vue').default
  const scope = vue.effectScope(), draw = scope.run(() => component.setup({}, { expose() {} }))
  const tree = () => nodes(draw({}, [])), text = () => tree().filter(n => typeof n.children === 'string').map(n => n.children).join('|')
  t.after(() => { life.unload.forEach(f => f()); scope.stop() })
  life.load.forEach(f => f({ orderNo: 'original-order' }))
  const result = { h, calls, life, tree, text, pay, setOrder: value => { currentOrder = value }, show: () => life.show[0](),
    button: regex => tree().find(n => n.type === 'button' && regex.test(String(n.children))) }
  if (options.autoShow !== false) { await result.show(); await tick() }
  return result
}
module.exports = { setup, unpaid, tick }
