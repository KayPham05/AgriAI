import assert from 'node:assert/strict';
import test from 'node:test';
import { loadAccount, signOutAccount } from '../../src/features/account/accountApi.ts';

const profile = {id:'user-a',fullName:'  Mai Anh  ',email:'mai@example.test',role:'User',isActive:true,createdAt:'2026-01-01T00:00:00Z',updatedAt:null,emailVerifiedAt:null,avatarUrl:null};
const response = (body=profile,status=200) => new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const deps = (extra={}) => ({apiOrigin:'https://api.example.test',readToken:async()=>'session-a',clearToken:async()=>{},request:async()=>response(),...extra});

test('S20-T1: missing credentials never request a private profile',async()=>{
 const result=await loadAccount('user-a',deps({readToken:async()=>null,request:async()=>assert.fail('Guest must not call profile')}));
 assert.deepEqual(result,{kind:'expired'});
});

test('loads only the current user profile using Bearer and no persistent cache',async()=>{
 const result=await loadAccount('user-a',deps({request:async(url,init)=>{
  assert.equal(url,'https://api.example.test/api/users/profile');
  assert.equal(init.method,'GET');assert.equal(init.headers.Authorization,'Bearer session-a');
  assert.equal(init.cache,'no-store');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');
  return response();
 }}));
 assert.equal(result.kind,'loaded');assert.equal(result.profile.fullName,'Mai Anh');
 assert.equal(result.profile.email,'mai@example.test');assert.equal(result.profile.avatarUri,null);
});

test('S20-T3: Admin and inactive responses never become mobile user profiles',async()=>{
 assert.deepEqual(await loadAccount('user-a',deps({request:async()=>response({...profile,role:'Admin'})})),{kind:'unsupported'});
 assert.deepEqual(await loadAccount('user-a',deps({request:async()=>response({...profile,isActive:false})})),{kind:'expired'});
 for(const body of [{...profile,id:'user-b'},{...profile,fullName:''},{...profile,email:null},{...profile,role:'Owner'},null]) {
  assert.deepEqual(await loadAccount('user-a',deps({request:async()=>response(body)})),{kind:'error',error:'service'});
 }
});

test('private avatars use their own authenticated adapter and become memory-only data URIs',async()=>{
 const calls=[];
 const result=await loadAccount('user-a',deps({request:async(url,init)=>{
  calls.push(url);assert.equal(init.headers.Authorization,'Bearer session-a');assert.equal(init.cache,'no-store');
  return calls.length===1?response({...profile,avatarUrl:'/api/users/avatar/avatars/user-a/picture.png'})
   :new Response(new Uint8Array([137,80,78,71]),{headers:{'Content-Type':'image/png'}});
 }}));
 assert.equal(calls[1],'https://api.example.test/api/users/avatar/avatars/user-a/picture.png');
 assert.equal(result.profile.avatarUri,'data:image/png;base64,iVBORw==');
});

test('never forwards Bearer to external or non-avatar image URLs',async()=>{
 for(const avatarUrl of ['https://evil.example/avatar.png','//evil.example/a','/api/auth/me','javascript:alert(1)','/api/users/avatar/key?token=private']) {
  let count=0;
  const result=await loadAccount('user-a',deps({request:async()=>{count++;return response({...profile,avatarUrl});}}));
  assert.equal(result.kind,'loaded');assert.equal(result.profile.avatarUri,null);assert.equal(result.profile.avatarUnavailable,true);assert.equal(count,1);
 }
});

test('unavailable or invalid avatars retain profile initials, while avatar 401 expires the session',async()=>{
 for(const asset of [new Response(null,{status:404}),new Response('text',{headers:{'Content-Type':'text/html'}}),new Response(null,{headers:{'Content-Type':'image/png','Content-Length':String(15*1024*1024+1)}})]) {
  let count=0;
  const result=await loadAccount('user-a',deps({request:async()=>++count===1?response({...profile,avatarUrl:'/api/users/avatar/a.png'}):asset}));
  assert.equal(result.kind,'loaded');assert.equal(result.profile.avatarUri,null);assert.equal(result.profile.avatarUnavailable,true);
 }
 let count=0;
 assert.deepEqual(await loadAccount('user-a',deps({request:async()=>++count===1?response({...profile,avatarUrl:'/api/users/avatar/a.png'}):new Response(null,{status:401})})),{kind:'expired'});
});

test('profile 401 is distinct from offline, service errors, malformed JSON and insecure release configuration',async()=>{
 assert.deepEqual(await loadAccount('user-a',deps({request:async()=>new Response(null,{status:401})})),{kind:'expired'});
 assert.deepEqual(await loadAccount('user-a',deps({request:async()=>{throw Error('offline');}})),{kind:'error',error:'network'});
 for(const request of [async()=>new Response(null,{status:503}),async()=>new Response('invalid json')])
  assert.deepEqual(await loadAccount('user-a',deps({request})),{kind:'error',error:'service'});
 for(const apiOrigin of ['http://api.example.test','invalid','https://user:password@api.example.test','https://api.example.test/path'])
  assert.deepEqual(await loadAccount('user-a',deps({apiOrigin,request:async()=>assert.fail('Do not transmit credentials')})),{kind:'error',error:'service'});
});

test('timeout preserves credentials, and closing the view ignores late profile responses',async()=>{
 const request=(_url,init)=>new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(Error('abort'))));
 assert.deepEqual(await loadAccount('user-a',deps({request,timeoutMs:5})),{kind:'error',error:'timeout'});
 const controller=new AbortController();
 const pending=loadAccount('user-a',deps({signal:controller.signal,request:async()=>{controller.abort();return response();}}));
 assert.deepEqual(await pending,{kind:'cancelled'});
});

test('S20-T2: logout requests server revocation before removing the local secret',async()=>{
 let stored='session-a';const order=[];
 const result=await signOutAccount(deps({readToken:async()=>stored,request:async(url,init)=>{
  assert.equal(url,'https://api.example.test/api/auth/logout');assert.equal(init.method,'POST');assert.equal(init.body,undefined);
  assert.equal(stored,'session-a');order.push('server');return new Response(null,{status:204});
 },clearToken:async()=>{order.push('local');stored=null;}}));
 assert.deepEqual(order,['server','local']);assert.equal(stored,null);assert.deepEqual(result,{kind:'signed-out',serverConfirmed:true});
});

test('offline and failed logout clear local credentials without claiming confirmed revocation',async()=>{
 for(const request of [async()=>{throw Error('offline');},async()=>new Response(null,{status:503})]) {
  let stored='session-a';
  assert.deepEqual(await signOutAccount(deps({request,clearToken:async()=>{stored=null;}})),{kind:'signed-out',serverConfirmed:false});
  assert.equal(stored,null);
 }
 assert.deepEqual(await signOutAccount(deps({request:async()=>new Response(null,{status:401})})),{kind:'signed-out',serverConfirmed:false});
 assert.deepEqual(await signOutAccount(deps({clearToken:async()=>{throw Error('locked storage');}})),{kind:'error',error:'storage'});
});
