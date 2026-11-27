const { test } = require('node:test')
const assert = require('node:assert/strict')
const { setup, tick, receipt, deferred } = require('./diamond-withdrawal-harness.cjs')

const overview = next => ({ player_id: 11, available_balance: '100.99', can_withdraw: true,
  debt_balance: 0, min_withdrawal_amount: 0.1, cash_withdrawal_cooldown_hours: 60,
  cash_withdrawal_next_at: next })
const cash = (extra = {}) => ({ withdrawal_no: 'WD-SYNTHETIC-1', amount: 12,
  payment_method: 'wechat', payment_method_text: '微信', status: 'pending_review',
  status_text: '待审核', account_name: '合成本人', account_no_masked: '********1234',
  created_at: '2026-11-12T00:00:00Z', ...extra })
const listTab = f => f.tree().find(n => n.children === '提现记录' && n.props?.onTap).props.onTap()
const editButton = (f, no = 'WD-SYNTHETIC-1') => f.tree().find(n => n.props?.['data-withdrawal-edit'] === no)
const editInput = (f, name, text) => f.tree().find(n => n.props?.['data-account-field'] === name).props['onUpdate:modelValue'](text)
const account = { withdrawal_no: 'WD-SYNTHETIC-1', payment_method: 'wechat', account_name: '合成本人', account_no: 'synthetic-original-1234' }

// Execute the real SFC, Vue reactivity and the actual API/request adapter.
// Only the transport is synthetic; no real accounts or transfers are used.
test('cash cooldown: actual SFC disables cash with next time but diamond exchange is unaffected', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-12T00:00:00Z').getTime() })
  const f = await setup(t, { transport: call => call.url.endsWith('/overview') ? overview('2026-11-14T12:00:00Z') : undefined })
  f.input(0, '12'); f.input(1, '合成本人'); f.input(2, 'synthetic-account')
  assert.equal(f.button().props.disabled, true)
  assert.match(f.text(), /现金提现需间隔60小时/)
  assert.match(f.text(), /下次可提现时间/)
  await f.tap()
  assert.equal(f.calls.request.filter(c => c.method === 'POST').length, 0)
  f.method(4)
  assert.equal(f.button().props.disabled, false)
  assert.doesNotMatch(f.text(), /现金提现需间隔60小时/)
  await f.tap()
  assert.equal(f.calls.request.find(c => c.method === 'POST').data.payment_method, 'diamonds')
})

test('cash cooldown: deadline expiry enables cash without network polling; hide clears the timer', async t => {
  const now = new Date('2026-11-12T00:00:00Z').getTime()
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now })
  const f = await setup(t, { transport: call => call.url.endsWith('/overview') ? overview('2026-11-12T00:00:01Z') : undefined })
  f.input(0, '12'); f.input(1, '合成本人'); f.input(2, 'synthetic-account')
  assert.equal(f.button().props.disabled, true)
  const count = f.calls.request.length
  t.mock.timers.tick(1001)
  assert.equal(f.button().props.disabled, false)
  assert.equal(f.calls.request.length, count)
  f.hooks.hide.forEach(fn => fn())
  t.mock.timers.tick(100000)
  assert.equal(f.calls.request.length, count)
})

test('cash account edit: owner edits original full account and posts only three fields on the same withdrawal', async t => {
  let item = cash()
  const f = await setup(t, { transport: call => {
    if (call.url.endsWith('/overview')) return overview(null)
    if (call.url.endsWith('/withdrawals') && call.method === 'GET') return { results: [item] }
    if (call.url.endsWith('/WD-SYNTHETIC-1/account')) {
      if (call.method === 'GET') return account
      item = cash({ payment_method: call.data.payment_method, account_name: call.data.account_name, account_no_masked: '********5678' })
      return item
    }
  } })
  listTab(f)
  assert.ok(editButton(f), 'Pending cash withdrawal has an edit action')
  await editButton(f).props.onTap()
  assert.equal(f.tree().find(n => n.props?.['data-account-field'] === 'account_no').testDirectives[0][1], account.account_no)
  const method = f.tree().find(n => n.props?.['data-account-method'])
  assert.deepEqual(method.props.range, ['微信', '支付宝', '银行卡', '其他'])
  method.props.onChange({ detail: { value: '1' } })
  editInput(f, 'account_name', ' 修改后本人 ')
  editInput(f, 'account_no', ' synthetic-new-5678 ')
  await f.tree().find(n => n.props?.['data-account-save']).props.onTap()
  const post = f.calls.request.find(c => c.method === 'POST')
  assert.equal(post.url, '/player/earnings/withdrawals/WD-SYNTHETIC-1/account')
  assert.deepEqual(post.data, { payment_method: 'alipay', account_name: '修改后本人', account_no: 'synthetic-new-5678' })
  assert.equal(post.header.Authorization, 'Bearer session-A')
  assert.ok(!Object.hasOwn(post.data, 'amount'))
  assert.match(f.text(), /修改后本人 · \*+5678/)
  assert.match(f.text(), /提现 12\.00 鱼干/)
  assert.deepEqual(f.calls.success, ['收款信息已修改'])
  assert.equal(f.tree().filter(n => n.props?.['data-account-field']).length, 0)
})

test('cash account edit: only pending-review cash has an editor; a cash cooldown does not block correcting it', async t => {
  const history = ['pending_review', 'pending_payment', 'paid', 'rejected', 'failed'].map((status, i) => cash({ status, withdrawal_no: `WD-STATE-${i}` }))
  history.push(cash({ payment_method: 'diamonds', withdrawal_no: 'WD-DIAMOND' }))
  const f = await setup(t, { history, transport: call => {
    if (call.url.endsWith('/overview')) return overview(new Date(Date.now() + 60000).toISOString())
    if (call.url.endsWith('/WD-STATE-0/account')) return { ...account, withdrawal_no: 'WD-STATE-0' }
  } })
  listTab(f)
  assert.deepEqual(f.tree().filter(n => n.props?.['data-withdrawal-edit']).map(n => n.props['data-withdrawal-edit']), ['WD-STATE-0'])
  await editButton(f, 'WD-STATE-0').props.onTap()
  assert.equal(f.tree().filter(n => n.props?.['data-account-field']).length, 2)
  assert.equal(f.button().props.disabled, true)
  assert.equal(f.tree().find(n => n.props?.['data-account-save']).props.disabled, false)
})

test('cash account edit: failed account read never treats the masked account as editable or submits an empty replacement', async t => {
  const f = await setup(t, { history: [cash()], transport: call => call.url.endsWith('/account') ? { error: { statusCode: 400, detail: '申请已进入待打款，不能修改' } } : undefined })
  listTab(f)
  await editButton(f).props.onTap()
  assert.match(f.text(), /申请已进入待打款，不能修改/)
  assert.equal(f.tree().filter(n => n.props?.['data-account-field']).length, 0)
  const save = f.tree().find(n => n.props?.['data-account-save'])
  assert.equal(save.props.disabled, true)
  await save.props.onTap()
  assert.equal(f.calls.request.filter(c => c.method === 'POST').length, 0)
})

test('cash account edit: save failure preserves the typed form and allows a deliberate retry of the same update', async t => {
  let attempts = 0
  const f = await setup(t, { history: [cash()], transport: call => {
    if (!call.url.endsWith('/account')) return
    if (call.method === 'GET') return account
    attempts++
    return attempts === 1 ? { error: { statusCode: 400, detail: '本次保存失败' } } : cash({ account_no_masked: '********9999' })
  } })
  listTab(f)
  await editButton(f).props.onTap()
  editInput(f, 'account_no', 'synthetic-retry-9999')
  await f.tree().find(n => n.props?.['data-account-save']).props.onTap()
  assert.match(f.text(), /本次保存失败/)
  assert.equal(f.tree().find(n => n.props?.['data-account-field'] === 'account_no').testDirectives[0][1], 'synthetic-retry-9999')
  assert.equal(attempts, 1, 'No automatic replay')
  assert.equal(f.tree().find(n => n.props?.['data-account-save']).props.disabled, false)
  await f.tree().find(n => n.props?.['data-account-save']).props.onTap()
  assert.equal(attempts, 2)
  assert.deepEqual(f.calls.request.filter(c => c.method === 'POST').map(c => c.data), [
    { payment_method: 'wechat', account_name: '合成本人', account_no: 'synthetic-retry-9999' },
    { payment_method: 'wechat', account_name: '合成本人', account_no: 'synthetic-retry-9999' }
  ])
})

test('cash account edit: hide/session switch clears private fields and ignores the previous account read response', async t => {
  const waiting = deferred()
  const f = await setup(t, { history: [cash()], transport: call => {
    if (call.url.endsWith('/overview')) return { ...overview(null), player_id: call.storage.client_profile.player.id }
    if (call.url.endsWith('/account')) return waiting.promise
  } })
  listTab(f)
  const opening = editButton(f).props.onTap()
  f.hooks.hide.forEach(fn => fn())
  f.storage.token = 'session-B'
  f.storage.client_profile = { id: 42, player: { id: 22 } }
  await f.refresh()
  waiting.resolve({ ...account, account_no: 'synthetic-private-old-account' })
  await opening
  listTab(f)
  assert.equal(f.tree().filter(n => n.props?.['data-account-field']).length, 0)
  assert.doesNotMatch(f.text(), /synthetic-private-old-account/)
  assert.equal(f.calls.request.filter(c => c.method === 'POST').length, 0)
})
