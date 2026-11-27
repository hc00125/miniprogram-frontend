// Pure synthetic commerce test helpers. Never imports or registers node:test cases.
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const root = path.join(__dirname, '..')
function load(file, uni, overrides = {}) {
  const mod = { exports: {} }
  const source = fs.readFileSync(path.join(root, file), 'utf8')
  new Function('require', 'module', 'exports', 'uni', 'getCurrentPages', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(id => overrides[id] || (id === '@/utils/purchaseAvailability' ? {getClientPlatform:()=> 'android',isIOSPurchaseEnabled:()=>true} : id === '@/utils/request' ? { BASE_URL: 'https://fixture.invalid/api' } : id.startsWith('@/') ? load('src/' + id.slice(2) + '.ts', uni, overrides) : require(id)), mod, mod.exports, uni, () => [])
  return mod.exports
}
function platform() { const store = { token: 'fixture-client', admin_token: 'fixture-admin' }, calls = [], events = []; return { store, calls, events, getStorageSync: k => store[k], setStorageSync: (k,v) => { store[k]=v }, removeStorageSync: k => { delete store[k] }, $emit: (...e) => events.push(e), showModal() {}, request: x => calls.push(x) } }
const status = order => ({ order_no: order, required_players: 2, eligible: false, can_submit: false, structurally_eligible: true, blockers: ['POLICY_UNCONFIRMED'], disabled_reason: '规则尚未确认', paid_diamonds: 0, processing_diamonds: 0, refunded_diamonds: 0, amount_options_diamonds: [], min_amount_diamonds: null, max_amount_diamonds: null, records: [], count: 0, next: null, previous: null })
module.exports = { load, platform, status }
