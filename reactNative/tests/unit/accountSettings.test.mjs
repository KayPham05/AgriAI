import assert from 'node:assert/strict';
import test from 'node:test';
import { updateAccountName, uploadAccountAvatar, getAccountSecurity, issueAccountChallenge, verifyAccountTwoFactor, changeAccountPassword } from '../../src/features/account/accountApi.ts';

const profile={id:'user-a',role:'User',fullName:'Mai Anh',email:'mai@example.test',isActive:true,avatarUrl:'/api/users/avatar/a.png'};
function fixture(status=200,body=profile){
 const calls=[];
 return {calls,deps:{apiOrigin:'https://api.example.test',readToken:async()=>'token',clearToken:async()=>{},
 request:async(url,init)=>{calls.push({url,init});return new Response(status===204?null:JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});}}};
}

test('S21-T1 trims name, sends only fullName and rejects empty or 61-character names locally',async()=>{
 const {calls,deps}=fixture();
 for(const name of [' ', 'a'.repeat(61)])assert.equal((await updateAccountName('user-a',name,deps)).kind,'invalid');
 assert.equal(calls.length,0);
 assert.deepEqual(await updateAccountName('user-a','  Mai Anh  ',deps),{kind:'saved',fullName:'Mai Anh'});
 assert.equal(calls[0].init.method,'PUT');assert.deepEqual(JSON.parse(calls[0].init.body),{fullName:'Mai Anh'});
 assert.equal(calls[0].init.headers.Authorization,'Bearer token');
});
test('profile mutation never accepts a foreign user, Admin response or failed response as saved',async()=>{
 for(const body of [{...profile,id:'foreign'},{...profile,role:'Admin'},{}]){
  const {deps}=fixture(200,body);assert.notEqual((await updateAccountName('user-a','Mai Anh',deps)).kind,'saved');
 }
 for(const status of [400,401,429,503]){
  const {deps}=fixture(status);assert.notEqual((await updateAccountName('user-a','Mai Anh',deps)).kind,'saved');
 }
});
test('S21-T2/T3 avatar is an independent multipart action with JPEG/PNG size boundaries',async()=>{
 const {calls,deps}=fixture();const body=new FormData();body.append('file',new Blob(['png'],{type:'image/png'}),'avatar.png');
 for(const value of [{size:0,type:'image/png'},{size:15*1024*1024+1,type:'image/png'},{size:2,type:'image/gif'}])
  assert.equal((await uploadAccountAvatar('user-a',{...value,body},deps)).kind,'invalid');
 assert.equal(calls.length,0);
 assert.deepEqual(await uploadAccountAvatar('user-a',{size:15*1024*1024,type:'image/png',body},deps),{kind:'uploaded'});
 assert.equal(calls[0].url,'https://api.example.test/api/users/avatar');assert.equal(calls[0].init.body,body);
 assert.equal(calls[0].init.headers['Content-Type'],undefined,'Native transport supplies multipart boundary');
 assert.deepEqual(await uploadAccountAvatar('user-a',{size:1,type:'image/jpeg',body},fixture(503).deps),{kind:'error',error:'service'});
});
test('S22-T1/T3 reads only the server boolean and never interprets failure as disabled',async()=>{
 assert.deepEqual(await getAccountSecurity(fixture(200,{enabled:true}).deps),{kind:'security',enabled:true});
 assert.deepEqual(await getAccountSecurity(fixture(200,{enabled:false}).deps),{kind:'security',enabled:false});
 for(const [status,body] of [[200,{}],[503,{}],[200,{enabled:'false'}]])assert.notEqual((await getAccountSecurity(fixture(status,body).deps)).kind,'security');
});
test('S23/S24 purpose-specific issue and resend use the desired state and newest challenge',async()=>{
 for(const [purpose,enabled,path] of [['password-change',undefined,'/api/users/change-password/code'],['two-factor',true,'/api/auth/two-factor/setup?enabled=true'],['two-factor',false,'/api/auth/two-factor/setup?enabled=false']]){
  const {calls,deps}=fixture(200,{challengeId:'new-challenge'});
  assert.deepEqual(await issueAccountChallenge({purpose,enabled},deps),{kind:'challenge',challengeId:'new-challenge'});
  assert.equal(calls[0].url,'https://api.example.test'+path);assert.equal(calls[0].init.method,'POST');
  assert.deepEqual(await issueAccountChallenge({purpose,enabled,challengeId:'old-challenge'},deps),{kind:'challenge',challengeId:'new-challenge'});
  assert.equal(calls[1].url,'https://api.example.test'+path.replace(/(\?|$)/,'/resend$1'));
  assert.deepEqual(JSON.parse(calls[1].init.body),{challengeId:'old-challenge'});
 }
 assert.deepEqual(await issueAccountChallenge({purpose:'two-factor',enabled:true,challengeId:'same'},fixture(200,{challengeId:'same'}).deps),{kind:'error',error:'service'});
});
test('S24 verify accepts only eight digits and HTTP 204, without saving a session',async()=>{
 const {calls,deps}=fixture(204);
 assert.equal((await verifyAccountTwoFactor({enabled:false,challengeId:'c',code:'1234'},deps)).kind,'invalid');assert.equal(calls.length,0);
 assert.deepEqual(await verifyAccountTwoFactor({enabled:false,challengeId:'c',code:'12345678'},deps),{kind:'verified'});
 assert.equal(calls[0].url,'https://api.example.test/api/auth/two-factor/setup/verify?enabled=false');
 assert.deepEqual(JSON.parse(calls[0].init.body),{challengeId:'c',code:'12345678'});
 for(const status of [200,400,429,503])assert.notEqual((await verifyAccountTwoFactor({enabled:true,challengeId:'c',code:'12345678'},fixture(status).deps)).kind,'verified');
});
test('S23-T1/T2 validates all password fields and sends exactly the five contract fields',async()=>{
 const input={currentPassword:'Old!123',newPassword:'New!456',confirmPassword:'New!456',verificationChallengeId:'c',verificationCode:'12345678'};
 const {calls,deps}=fixture(204);
 for(const patch of [{currentPassword:''},{newPassword:'short'},{newPassword:'Old!123',confirmPassword:'Old!123'},{confirmPassword:'wrong'},{verificationCode:'abc'},{verificationChallengeId:''},{newPassword:'é'.repeat(37),confirmPassword:'é'.repeat(37)}])
  assert.equal((await changeAccountPassword({...input,...patch},deps)).kind,'invalid');
 assert.equal(calls.length,0);
 assert.deepEqual(await changeAccountPassword({...input,untrusted:'discard'},deps),{kind:'password-changed'});
 assert.deepEqual(JSON.parse(calls[0].init.body),input);assert.equal(calls[0].url,'https://api.example.test/api/users/change-password');
 assert.notEqual((await changeAccountPassword(input,fixture(400).deps)).kind,'password-changed');
});
test('S23-T3 maps throttling and service errors, sends once and keeps local tokens',async()=>{
 for(const [status,error] of [[400,'rejected'],[409,'conflict'],[429,'rate-limited'],[503,'service']]){
  const {calls,deps}=fixture(status);deps.clearToken=async()=>assert.fail('Challenge actions never clear a session');
  assert.deepEqual(await issueAccountChallenge({purpose:'password-change'},deps),{kind:'error',error});assert.equal(calls.length,1);
 }
});
