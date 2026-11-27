const { test } = require('node:test')
const assert = require('node:assert/strict')
const { harness } = require('./commerce-sfc-harness.cjs')
const { setup, tick, unpaid, paid } = require('./order-balance-payment-harness.cjs')

const notStarted = (stage = 'refund_sync') => ({
  statusCode: 502, code: 'COIN_REFUND_SYNC_FAILED', status: 'not_started',
  payment_attempted: false, order_no: 'original-order', payment_stage: stage,
  detail: '历史退钻同步暂时失败，本次未发起扣款，请稍后重试'
})
function fixture(post) {
  const requests = [], logins = []
  const h = harness({ '@/utils/request': { default: { post: async (url, data) => {
    requests.push({ url, data }); return post(requests.length, data)
  } } } })
  h.uni.login = options => { const code = `preflight-code-${logins.length + 1}`; logins.push(code); options.success({ code }) }
  return { api: h.load('src/api/wallet.ts'), requests, logins }
}

for (const stage of ['refund_sync_login', 'refund_sync']) {
  test(`authoritative ${stage} failure before debit is not uncertain and never auto-resubmits`, async () => {
    const f = fixture(() => { throw notStarted(stage) })
    await assert.rejects(f.api.payOrderWithBalance('original-order'), error => {
      assert.equal(error.balancePaymentUncertain, false)
      assert.equal(error.payment_attempted, false)
      assert.equal(error.detail, notStarted().detail)
      return true
    })
    assert.equal(f.requests.length, 1)
    assert.equal(f.logins.length, 1)
  })
}

for (const [name, patch] of [
  ['missing boolean', { payment_attempted: undefined }],
  ['string false is not authoritative', { payment_attempted: 'false' }],
  ['wrong order', { order_no: 'another-order' }],
  ['missing phase', { payment_stage: undefined }],
  ['debit dispatch phase', { payment_stage: 'currency_pay' }],
  ['unrecognised code', { code: 'ANOTHER_ERROR' }],
  ['uncertain status takes priority', { status: 'unknown' }],
  ['pending code takes priority', { code: 'ORDER_PAYMENT_PENDING' }]
]) {
  test(`${name} must not unlock a potentially dispatched 502`, async () => {
    const f = fixture(() => { throw { ...notStarted(), ...patch } })
    await assert.rejects(f.api.payOrderWithBalance('original-order'), error => error.balancePaymentUncertain === true)
    assert.equal(f.requests.length, 1)
  })
}

test('actual SFC displays historical refund failure and allows one explicit retry of the same order', async t => {
  let isPaid = false
  const f = await setup(t, {
    post: count => { if (count === 1) throw notStarted(); isPaid = true; return paid() },
    getOrder: () => isPaid ? { ...unpaid(), paid: true, status: '待开打' } : unpaid()
  })
  f.tap(); await tick()
  assert.equal(f.calls.post.length, 1)
  assert.equal(f.calls.success.length, 0)
  assert.equal(f.payButton()?.props.disabled, false)
  assert.match(f.text(), /历史退钻同步暂时失败，本次未发起扣款，请稍后重试/)
  assert.doesNotMatch(f.text(), /钻石支付结果正在确认|钻石已扣除|支付成功/)
  assert.match(f.text(), /当前可用 💎150/)
  assert.equal(f.h.storage.virtual_payment_confirmation_pending, undefined)
  f.tap(); await tick()
  assert.equal(f.calls.post.length, 2)
  assert.equal(f.calls.success.length, 1)
  assert.ok(f.calls.post.every(call => call.data.order_no === 'original-order'))
  assert.notEqual(f.calls.post[0].data.code, f.calls.post[1].data.code)
})

test('definite preflight failure is not persisted as an uncertain-payment lock on reopen', async t => {
  const f = await setup(t, { post: () => { throw notStarted('refund_sync_login') } })
  f.tap(); await tick()
  assert.equal(f.calls.post.length, 1)
  const reopened = await setup(t, { storage: f.h.storage })
  assert.equal(reopened.payButton()?.props.disabled, false)
  assert.doesNotMatch(reopened.text(), /钻石支付结果正在确认/)
})
