const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const fixture=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../test-evidence/backend-dto.json'),'utf8'));
function setup(){
 const storage=new Map([['token','synthetic-session'],['player',{id:999,is_online:true}],['player_online_status','1'],['client_profile',{id:fixture.profile.id,nickname:'stale',player_status:'approved',player:{id:999,is_online:true}}]]);
 let dto=fixture;
 const api={getClientProfileApi:async()=>dto.profile,getPlayerApplyStatusApi:async()=>dto.apply_status};
 const module={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/utils/client.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 const uni={getStorageSync:k=>storage.get(k)||'',setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k)};
 vm.runInNewContext(code,{module,exports:module.exports,uni,require:n=>{if(n==='@/api/client')return api;if(n==='@/utils/diamonds')return {diamondsFrom:(v,x)=>v??Number(x||0)*10};throw Error(n)}});
 return {client:module.exports,storage,api,setDTO:v=>dto=v};
}
test('real Session/Django/PG removed DTO clears all active-player cache through apply-status',async()=>{
 const h=setup();await h.client.syncPlayerApplyStatus();
 assert.equal(h.client.getClientProfile().player_status,'removed');assert.equal(h.storage.has('player'),false);assert.equal(h.storage.has('player_online_status'),false);
 assert.equal(await h.client.isApprovedPlayer(),false);assert.equal(h.storage.get('token'),'synthetic-session');
 assert.equal(h.client.getClientProfile().application.status,'approved');
});
test('real backend profile DTO does not lose ordinary client or wallet and cannot fall back to approved on failure',async()=>{
 const h=setup();await h.client.syncClientProfile();assert.equal(h.storage.has('player'),false);assert.equal(h.client.getClientProfile().id,fixture.profile.id);
 assert.equal(h.client.getClientProfile().wallet.balance_diamonds,fixture.profile.wallet.balance_diamonds);
 h.api.getPlayerApplyStatusApi=async()=>{throw Error('offline')};assert.equal(await h.client.isApprovedPlayer(),false);
});
test('historical approved marker without a current Player never creates an active identity',()=>{
 const h=setup();h.client.saveClientProfile({id:1,nickname:'missing',player_status:'approved',player:null,application:{status:'approved'}});
 assert.equal(h.client.getClientProfile().player_status,'none');assert.equal(h.storage.has('player'),false);
});
