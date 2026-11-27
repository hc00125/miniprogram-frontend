const test = require('node:test')
const assert = require('node:assert/strict')
const { harness } = require('./commerce-sfc-harness.cjs')

const params = { signData: 'fixture-sign-data', paySig: 'fixture-pay-signature', signature: 'fixture-user-signature', mode: 'short_series_coin', payment_no: 'recharge-original', checkout_order_no: 'original-order' }

test('checkout cashier cancellation still queries and completes an already-paid order', async () => {
  const calls = []
  const h = harness({ '@/api/pay': { queryVirtualPayment: async no => { calls.push(no); return { status: 'paid', order_no: 'original-order' } } } })
  h.uni.requestVirtualPayment = args => args.fail({ errCode: -2, errMsg: 'requestVirtualPayment:fail cancel' })
  const result = await h.load('src/utils/virtual-payment.ts').requestWechatVirtualPayment(params)
  assert.equal(result.status, 'paid')
  assert.deepEqual(calls, ['recharge-original'])
})

test('checkout credited recharge alone is not order payment success', async () => {
  let queries = 0
  const h = harness({ '@/api/pay': { queryVirtualPayment: async () => ++queries === 1
    ? { status: 'credited', checkout_order_no: 'original-order' }
    : { status: 'paid', order_no: 'original-order' } } })
  h.uni.requestVirtualPayment = args => args.success({})
  const result = await h.load('src/utils/virtual-payment.ts').requestWechatVirtualPayment(params)
  assert.equal(result.status, 'paid')
  assert.equal(queries, 2)
})

test('cashier cancellation with verified unpaid cash returns the original cancellation', async () => {
  let queries = 0
  const cancelled = { errCode: -2, errMsg: 'requestVirtualPayment:fail cancel' }
  const h = harness({ '@/api/pay': { queryVirtualPayment: async () => ++queries === 1
    ? { status: 'paying', cash_payment_status: 'unpaid', checkout_order_no: 'original-order' }
    : { status: 'closed' } } })
  h.uni.requestVirtualPayment = args => args.fail(cancelled)
  await assert.rejects(h.load('src/utils/virtual-payment.ts').requestWechatVirtualPayment(params), error => error === cancelled)
  assert.equal(queries, 1)
})

test('a cancelled checkout with received cash is not reported as payment success or retried', async () => {
  const calls = []
  const h = harness({ '@/utils/request': { default: { post: async url => {
    calls.push(url)
    return { status: 'cancelled', cash_status: 'credited', checkout_cancel_requested: true, can_finalize: false, checkout_order_no: 'original-order', detail: '订单已取消，已收款待处理' }
  } } } })
  h.uni.requestVirtualPayment = args => args.fail({ errCode: -2 })
  h.uni.login = () => { throw new Error('cancelled checkout must not request a new spending code') }
  const virtual = h.load('src/utils/virtual-payment.ts')
  await assert.rejects(virtual.requestWechatVirtualPayment(params), error => error.checkoutCancelled === true && !virtual.isVirtualPaymentConfirmationPending(error))
  assert.deepEqual(calls, ['/pay/wechat/virtual/query/recharge-original'])
})
