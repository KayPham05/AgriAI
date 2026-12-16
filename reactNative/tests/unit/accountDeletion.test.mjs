import test from 'node:test';
import assert from 'node:assert/strict';
import { deletionCapability, issueDeletion, resendDeletion, confirmDeletion, deletionStatus } from '../../src/features/account/accountDeletionApi.ts';

const id='00000000-0000-0000-0000-000000000001';
const second='00000000-0000-0000-0000-000000000002';
const receipt={requestId:id,challengeId:id,statusToken:'a'.repeat(64),userId:'owner',origin:'https://api.example.test'};
function fixture(responses){
 const calls=[];
 return {calls,deps:{apiOrigin:receipt.origin,readToken:async()=>'jwt',clearToken:async()=>{},request:async(url,init)=>{
  calls.push({url,init});const next=responses.shift();if(next instanceof Error)throw next;
  return new Response(next[0]===204?null:JSON.stringify(next[1]),{status:next[0]});
 }}};
}
test('availability requires the exact server retention/reauthentication contract',async()=>{
 for(const body of [{available:false},{available:true},{available:true,retentionPolicy:'delete-history',reauthentication:'email-otp'}])
  assert.notEqual((await deletionCapability(fixture([[200,body]]).deps)).kind,'available');
 assert.deepEqual(await deletionCapability(fixture([[404,{}]]).deps),{kind:'unavailable'});
 assert.deepEqual(await deletionCapability(fixture([[200,{available:true,retentionPolicy:'anonymized-history',reauthentication:'email-otp'}]]).deps),{kind:'available'});
});
test('issue and resend use a separate purpose and replace the challenge',async()=>{
 const {deps,calls}=fixture([[200,{...receipt,retentionPolicy:'anonymized-history'}],[200,{challengeId:second}]]);
 assert.equal((await issueDeletion('owner',deps)).kind,'issued');
 assert.equal((await resendDeletion(receipt,deps)).challengeId,second);
 assert.equal(calls[0].url,receipt.origin+'/api/users/account-deletion/code');
 assert.deepEqual(JSON.parse(calls[1].init.body),{requestId:id,challengeId:id});
 assert.notEqual((await resendDeletion(receipt,fixture([[200,{challengeId:id}]]).deps)).kind,'resent');
});
test('confirm validates consent and digits before I/O, persists proof before POST, accepts only 204',async()=>{
 const {deps,calls}=fixture([[204]]);const saved=[];
 assert.equal((await confirmDeletion(receipt,'123',true,async()=>{},deps)).kind,'invalid');
 assert.equal((await confirmDeletion(receipt,'12345678',false,async()=>{},deps)).kind,'invalid');
 assert.equal(calls.length,0);
 assert.equal((await confirmDeletion(receipt,'12345678',true,async r=>saved.push(r),deps)).kind,'completed');
 assert.deepEqual(saved,[receipt]);assert.equal(calls.length,1);
 assert.deepEqual(JSON.parse(calls[0].init.body),{requestId:id,challengeId:id,code:'12345678',acknowledgedImpact:true});
 const storage=fixture([[204]]);
 assert.equal((await confirmDeletion(receipt,'12345678',true,async()=>{throw Error('locked');},storage.deps)).kind,'storage-error');
 assert.equal(storage.calls.length,0);
});
test('ambiguous submit reads anonymous receipt after revocation; failed status is never completed',async()=>{
 for(const first of [[401,{}],[503,{}],new Error('network')]){
  const {deps,calls}=fixture([first,[200,{state:'completed',retentionPolicy:'anonymized-history'}]]);
  assert.equal((await confirmDeletion(receipt,'12345678',true,async()=>{},deps)).kind,'completed');
  assert.equal(calls[1].init.headers.Authorization,undefined);
  assert.equal(calls[1].init.headers['X-Deletion-Receipt'],receipt.statusToken);
  assert.ok(!calls[1].url.includes(receipt.statusToken));
 }
 for(const state of ['failed','pending','invented']){
  assert.notEqual((await confirmDeletion(receipt,'12345678',true,async()=>{},fixture([[503,{}],[200,{state,retentionPolicy:'anonymized-history'}]]).deps)).kind,'completed');
 }
});
test('receipt never leaves its original backend and invalid proofs never make requests',async()=>{
 const {deps,calls}=fixture([]);
 for(const value of [{...receipt,origin:'https://evil.example'},{...receipt,statusToken:'bad'},{...receipt,requestId:'../other'}])
  assert.notEqual((await deletionStatus(value,deps)).kind,'completed');
 assert.equal(calls.length,0);
 assert.notEqual((await deletionStatus(receipt,fixture([[200,{state:'completed'}]]).deps)).kind,'completed');
});
test('malformed challenges, failed authorization and storage failures cannot authorize deletion',async()=>{
 for(const [status,body] of [[200,{}],[200,null],[200,{retentionPolicy:'anonymized-history',requestId:id,challengeId:id,statusToken:'bad'}],[401,{}],[503,{}]]){
  assert.notEqual((await issueDeletion('owner',fixture([[status,body]]).deps)).kind,'issued');
  assert.notEqual((await resendDeletion(receipt,fixture([[status,body]]).deps)).kind,'resent');
 }
 const {deps,calls}=fixture([]);deps.readToken=async()=>{throw Error('locked');};
 assert.equal((await deletionCapability(deps)).kind,'error');assert.equal(calls.length,0);
 assert.equal((await resendDeletion({...receipt,statusToken:'bad'},deps)).kind,'invalid');
 assert.equal((await deletionCapability(fixture([[503,{}]]).deps)).kind,'error');
});
test('missing, malformed and unavailable receipts never assert completion',async()=>{
 for(const [status,body,kind] of [[404,{},'expired'],[503,{},'error'],[200,null,'error'],[200,{state:'unknown',retentionPolicy:'anonymized-history'},'error']]){
  assert.equal((await deletionStatus(receipt,fixture([[status,body]]).deps)).kind,kind);
 }
 const {deps,calls}=fixture([]);const controller=new AbortController();controller.abort();deps.signal=controller.signal;
 assert.equal((await deletionStatus(receipt,deps)).kind,'error');assert.equal(calls.length,0);
});
test('receipt timeout aborts transport without clearing session or claiming completion',async()=>{
 const {deps}=fixture([]);let aborted=false;
 deps.timeoutMs=5;deps.request=async(url,init)=>new Promise((resolve,reject)=>{
  init.signal.addEventListener('abort',()=>{aborted=true;reject(Error('timeout'));},{once:true});
 });
 assert.equal((await deletionStatus(receipt,deps)).kind,'error');assert.equal(aborted,true);
 for(const status of [400,404,409])assert.equal((await confirmDeletion(receipt,'12345678',true,async()=>{},fixture([[status,{}]]).deps)).kind,'invalid');
});
