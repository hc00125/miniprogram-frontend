const test = require('node:test')
const assert = require('node:assert/strict')
const { page, fixturePlayer, text } = require('./player-discovery-harness.cjs')
// Explicit synthetic API fixtures; run the real SFC, template and request adapter.
const types = [{ id: 1, name: '女陪', priority: 1 }, { id: 4, name: '魔王陪', priority: 4 }]
const labels = h => h.elements('filter').map(text)
const select = (h, name) => { const filter = h.elements('filter').find(n => text(n) === name); assert.ok(filter, `missing backend category ${name}`); filter.props.onTap() }
test('PT01 categories use current backend names and filter a renamed type by stable id', async t => {
  const h = page({ playerTypes: types }); t.after(h.unmount)
  h.show(); await h.settle(0, [fixturePlayer(11), fixturePlayer(12, { type_id: 4, type_name: '魔王陪' })])
  assert.equal(h.typeRequests.length, 1, 'page must request backend type configuration')
  assert.deepEqual(labels(h), ['全部', '女陪', '魔王陪', '在线'])
  select(h, '魔王陪'); await h.flush()
  assert.equal(h.state.activeFilter.value, 4)
  assert.deepEqual(Array.from(h.state.filteredPlayers.value, p => p.id), [12])
  // A stale display label must not remove a player whose immutable type id matches.
  h.state.players.value[1].type_name = '明星陪'; await h.flush()
  assert.deepEqual(Array.from(h.state.filteredPlayers.value, p => p.id), [12])
})
test('PT02 manual refresh synchronizes renamed and added categories while preserving selected type id', async t => {
  const h = page({ manualTypes: true }); t.after(h.unmount)
  h.show(); await h.settleTypes(0, types); await h.settle(0, [fixturePlayer(12, { type_id: 4, type_name: '魔王陪' })])
  select(h, '魔王陪'); await h.flush()
  const refreshing = h.state.handleManualRefresh()
  assert.equal(h.typeRequests.length, 2, 'manual refresh must reload backend categories too')
  await h.settleTypes(1, [{ id: 4, name: '新名称', priority: 4 }, { id: 8, name: '新分类', priority: 8 }])
  await h.settle(1, [fixturePlayer(12, { type_id: 4, type_name: '新名称' })]); await refreshing
  assert.deepEqual(labels(h), ['全部', '新名称', '新分类', '在线'])
  assert.equal(h.state.activeFilter.value, 4)
  assert.deepEqual(Array.from(h.state.filteredPlayers.value, p => p.id), [12])
  assert.equal(h.state.refreshing.value, false)
})
test('PT03 an older type response cannot restore an obsolete backend category name', async t => {
  const h = page({ manualTypes: true }); t.after(h.unmount)
  h.show(); h.show()
  await h.settleTypes(1, types)
  await h.settleTypes(0, [{ id: 4, name: '明星陪', priority: 4 }])
  assert.deepEqual(labels(h), ['全部', '女陪', '魔王陪', '在线'])
})
test('PT04 removed categories reset a now-hidden selection to all', async t => {
  const h = page({ manualTypes: true }); t.after(h.unmount)
  h.show(); await h.settleTypes(0, types); await h.settle(0, [fixturePlayer(11), fixturePlayer(12, { type_id: 4, type_name: '魔王陪' })])
  select(h, '魔王陪'); await h.flush()
  const updated = h.state.fetchPlayerTypes()
  await h.settleTypes(1, [types[0]]); await updated
  assert.deepEqual(labels(h), ['全部', '女陪', '在线'])
  assert.equal(h.state.activeFilter.value, 'all')
  assert.deepEqual(Array.from(h.state.filteredPlayers.value, p => p.id), [11, 12])
})
test('PT05 category request failure preserves the loaded list and never reports a complete refresh success', async t => {
  const h = page({ manualTypes: true }); t.after(h.unmount)
  h.show(); await h.settleTypes(0, types); await h.settle(0, [fixturePlayer(12, { type_id: 4, type_name: '魔王陪' })])
  select(h, '魔王陪'); await h.flush()
  const refreshing = h.state.handleManualRefresh()
  await h.failTypes(1); await h.settle(1, [fixturePlayer(12, { type_id: 4, type_name: '魔王陪' })]); await refreshing
  assert.deepEqual(labels(h), ['全部', '女陪', '魔王陪', '在线'])
  assert.deepEqual(Array.from(h.state.filteredPlayers.value, p => p.id), [12])
  assert.equal(h.feedback.some(item => item.title === '刷新成功'), false)
  assert.equal(h.feedback.at(-1).title, '陪玩分类刷新失败，请稍后重试')
  assert.equal(h.state.refreshing.value, false)
})
test('PT06 unmounted pages ignore late category responses and never start new category reads', async t => {
  const h = page({ manualTypes: true }); t.after(h.unmount)
  h.show(); h.unmount(); await h.settleTypes(0, types)
  assert.deepEqual(Array.from(h.state.filters.value, item => item.name), ['全部', '在线'])
  await h.state.fetchPlayerTypes(); assert.equal(h.typeRequests.length, 1)
  assert.equal(h.feedback.length, 0)
})
