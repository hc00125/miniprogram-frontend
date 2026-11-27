const { test } = require('node:test')
const assert = require('node:assert/strict')
const { setup } = require('./diamond-withdrawal-harness.cjs')

// Synthetic frozen DTOs only: transport is local, not Django or a real account.
const earning = (fields = {}) => ({
  id: 9101, order_no: 'SYNTHETIC-ORDER-1', source: 'order', surcharge_no: null,
  boss_name: '合成老板', package_name: '普通娱乐商品', gross_amount: 1000,
  commission_rate: 16, commission_amount: 160, net_amount: 840,
  reversed_amount: 0, debt_offset_amount: 0, status: 'available', status_text: '可提现',
  review_until: '', available_amount: 840, withdrawing_amount: 0, withdrawn_amount: 0,
  created_at: '2026-11-03T08:00:00Z', ...fields
})
const setupEarnings = (t, items, options = {}) => setup(t, {
  ...options,
  transport: (call, calls) => call.url.endsWith('/settlements')
    ? { count: items.length, results: structuredClone(items) }
    : options.transport?.(call, calls)
})
const recordTexts = f => f.tree()
  .filter(node => typeof node.children === 'string' && node.props?.class === 'record-no')
  .map(node => node.children)

test('earnings display ED-SPEC-001: actual SFC renders one complete purchased snapshot spec without consulting current profile', async t => {
  const spec = '六套五弹+娱乐 · 双人/2小时 · 原购买完整规格'
  const f = await setupEarnings(t, [earning({ spec_name: spec })], {
    storage: { token: 'synthetic-gold', client_profile: { id: 41, player: { id: 11, player_type: 'gold', level: '金牌', commission_rate: 25 } } }
  })
  assert.equal(recordTexts(f).filter(text => text === `规格：${spec}`).length, 1)
  assert.match(f.text(), /平台抽成 16%/)
  assert.match(f.text(), /订单应得鱼干\|840\.00/)
  assert.ok(f.calls.request.every(call => !/catalog|package|spec/.test(call.url)), 'No current catalog lookup may invent a historical spec')
})

test('earnings display ED-RATE-002: actual SFC preserves legal fractional and boundary rates without changing any earnings amounts', async t => {
  for (const [rate, expected] of [[16.25, '16.25'], [16, '16'], [25, '25'], [0, '0'], [100, '100'], ['0.25', '0.25'], ['16.50', '16.5']]) {
    const item = earning({ commission_rate: rate, commission_amount: 321.12, net_amount: 678.88 })
    const f = await setupEarnings(t, [item])
    assert.ok(f.text().includes(`平台抽成 ${expected}%`), `rate ${rate}: ${f.text()}`)
    assert.match(f.text(), /分配收入\|1000\.00 鱼干/)
    assert.match(f.text(), /-321\.12 鱼干/)
    assert.match(f.text(), /订单应得鱼干\|678\.88/)
    assert.match(f.text(), /订单应得折合人民币\|¥67\.89/)
    assert.equal(f.calls.request.filter(call => call.method === 'POST').length, 0)
  }
})

test('earnings display ED-SOURCE-003: actual SFC labels only the server-confirmed effective rate source and never guesses adjustment', async t => {
  const cases = [
    [{ commission_rate_source: 'purchase_snapshot', commission_rate_source_label: '下单时费率' }, '下单时费率'],
    [{ commission_rate_source: 'order_adjustment', commission_rate_source_label: '订单调整费率' }, '订单调整费率'],
    [{ commission_rate_source: 'settled', commission_rate_source_label: '本单结算费率' }, '本单结算费率'],
    [{ source: 'surcharge', surcharge_no: 'SYNTHETIC-SURCHARGE', commission_rate_source: 'surcharge', commission_rate_source_label: '加价结算费率' }, '加价结算费率'],
    [{ commission_rate_source: 'purchase_snapshot' }, '下单时费率'],
    [{ commission_rate_source: 'order_adjustment' }, '订单调整费率'],
    [{ commission_rate_source: 'surcharge' }, '加价结算费率'],
    [{}, '本单结算费率'],
    [{ commission_rate_source: 'unknown', commission_rate_source_label: '订单调整费率', commission_rate_override: 16 }, '本单结算费率'],
    [{ commission_rate_source_label: '订单调整费率', commission_rate_override: 16 }, '本单结算费率']
  ]
  for (const [fields, expected] of cases) {
    const f = await setupEarnings(t, [earning({ commission_rate: 16.25, ...fields })])
    assert.ok(f.text().includes(`平台抽成 16.25%（${expected}）`), `${JSON.stringify(fields)}: ${f.text()}`)
    if (fields.source === 'surcharge') assert.match(f.text(), /加价收益 · SYNTHETIC-SURCHARGE/)
    assert.match(f.text(), /-160\.00 鱼干/)
    assert.match(f.text(), /订单应得鱼干\|840\.00/)
    assert.equal(f.calls.request.filter(call => call.method === 'POST').length, 0)
  }
})

test('earnings display ED-LEGACY-004: missing history spec and all new DTO fields keep old wages, cash rules and original empty-input warning working', async t => {
  for (const specFields of [{}, { spec_name: '' }, { spec_name: null }]) {
    const f = await setupEarnings(t, [earning(specFields)], { balance: 1198.39 })
    assert.equal(recordTexts(f).filter(text => text.startsWith('规格：')).length, 0)
    assert.match(f.text(), /平台抽成 16%（本单结算费率）/)
    assert.match(f.text(), /订单应得鱼干\|840\.00/)
    assert.match(f.text(), /请输入有效的提现鱼干数量/)
    assert.equal(f.button().props.disabled, true)
    f.all()
    assert.match(f.text(), /预计折合人民币 ¥119\.83/)
    f.input(1, '合成本人'); f.input(2, 'synthetic-cash-account')
    await f.tap()
    assert.equal(f.calls.request.find(call => call.method === 'POST').data.amount, 1198.3)
    f.input(0, '0.09')
    assert.match(f.text(), /最低提现 0\.10 鱼干/)
    assert.equal(f.button().props.disabled, true)
    f.input(0, '0.1'); f.input(1, '合成本人'); f.input(2, 'synthetic-cash-account')
    assert.equal(f.button().props.disabled, false)
    assert.match(f.text(), /预计折合人民币 ¥0\.01/)
    await f.tap()
    assert.deepEqual(f.calls.request.filter(call => call.method === 'POST')[1].data, {
      amount: 0.1, payment_method: 'wechat', account_name: '合成本人', account_no: 'synthetic-cash-account', request_note: ''
    })
    assert.match(f.calls.confirm[1][0], /提现0\.1鱼干（折合人民币¥0\.01）/)
    assert.deepEqual(f.calls.success, ['提现申请已提交，等待财务审核', '提现申请已提交，等待财务审核'])
  }
})

test('earnings display ED-TEXT-005: actual template keeps malicious purchased spec and server label as text, never markup or executable props', async t => {
  const hostile = '</text><script>globalThis.earningsInjected=1</script><img src=x onerror="attack()"> & {{ attack() }}'
  const f = await setupEarnings(t, [earning({
    spec_name: hostile, package_name: hostile, boss_name: hostile,
    commission_rate_source: 'purchase_snapshot', commission_rate_source_label: hostile
  })])
  assert.equal(recordTexts(f).filter(text => text === `规格：${hostile}`).length, 1)
  assert.ok(f.text().includes(`平台抽成 16%（${hostile}）`))
  assert.ok(f.tree().some(node => node.props?.class === 'record-title' && node.children === hostile))
  assert.equal(f.tree().filter(node => ['script', 'img', 'iframe'].includes(node.type)).length, 0)
  assert.ok(f.tree().every(node => !node.props?.innerHTML && !node.props?.onerror))
  assert.equal(globalThis.earningsInjected, undefined)
  assert.equal(f.calls.request.filter(call => call.method === 'POST').length, 0)
})
