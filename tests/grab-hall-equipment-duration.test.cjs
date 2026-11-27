const { test } = require('node:test')
const assert = require('node:assert/strict')
const { harness, nodes } = require('./staff-custom-harness.cjs')

const textOf = node => nodes(node).filter(item => typeof item.children === 'string').map(item => item.children).join('|')

test('public hall cards show each order equipment and service hours from the existing list DTO', async t => {
  const orders = [
    { order_no: 'hall-equipment-fixture-A', package_name: '六套护航', booked_hours: 2, required_players: 3, current_players: 1, boss_note: '请提前准备', created_at: '2026-11-12T10:00:00+08:00', can_grab: true },
    { order_no: 'hall-equipment-fixture-B', package_name: '基础装备训练', booked_hours: 3, required_players: 2, current_players: 0, boss_note: '', created_at: '2026-11-12T11:00:00+08:00', can_grab: false },
  ]
  const h = harness({ request: async (method, url) => {
    if (url === '/player/me') return { id: 9, is_online: true }
    if (url === '/boss/player-types' || url === '/player/designation-invitations') return []
    if (url === '/player/available-orders') return orders
    return { message: '' }
  } })
  const page = h.page('src/pages/player/grab/index.vue')
  t.after(() => page.dispose())
  for (const mounted of h.hooks.mounted) await mounted()
  const cards = page.byClass('order-card')
  assert.equal(cards.length, 2)
  for (const [index, expectedHours] of ['2小时', '3小时'].entries()) {
    const text = textOf(cards[index])
    assert.match(text, /装备/)
    assert.ok(text.includes(orders[index].package_name), text)
    assert.match(text, /服务时长/)
    assert.ok(text.includes(expectedHours), text)
    assert.match(text, /发布时间|陪玩类型|人数/)
    assert.match(text, /立即抢单/)
  }
  assert.ok(!textOf(cards[0]).includes(orders[1].package_name))
  assert.match(textOf(cards[0]), /请提前准备/)
  assert.match(textOf(cards[1]), /老板备注：无/)
  assert.equal(page.byClass('grab-btn')[0].props.disabled, false)
  assert.equal(page.byClass('grab-btn')[1].props.disabled, true)
  assert.equal(h.calls.filter(call => call.method === 'post').length, 0)
  assert.equal(h.calls.filter(call => call.method === 'get' && call.url.startsWith('/player/order/')).length, 0)
})
