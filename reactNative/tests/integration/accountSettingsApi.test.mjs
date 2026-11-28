import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {updateAccountName,uploadAccountAvatar,getAccountSecurity,issueAccountChallenge,verifyAccountTwoFactor,changeAccountPassword} from '../../src/features/account/accountApi.ts';
import {submitLogin,verifyLoginOtp} from '../../src/features/auth/submitLogin.ts';

const origin=new URL(process.env.AGRI_ACCOUNT_API_URL);
assert.equal(origin.origin,'http://127.0.0.1:15066');
assert.match(process.env.AGRI_ACCOUNT_QA_DB,/^agri-recovery-[0-9a-f]{8}-db$/);
const inbox=process.env.AGRI_RECOVERY_INBOX;assert.ok(inbox);
async function codeFor(email,subject){
 for(let attempt=0;attempt<30;attempt++){
  const messages=await Promise.all((await readdir(inbox)).filter(f=>f.endsWith('.json')).map(async f=>JSON.parse(await readFile(join(inbox,f),'utf8'))));
  const code=messages.find(m=>m.to===email&&m.subject===subject)?.body.match(/>([0-9]{8})<\/div>/)?.[1];
  if(code)return code;
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 assert.fail('Expected a purpose-specific email delivered by the isolated SMTP server');
}
async function account(){
 const email=`settings-${randomUUID()}@example.test`,password='InitialQa!123';
 const response=await fetch(new URL('/api/auth/register',origin),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,fullName:'Settings QA'})});
 assert.equal(response.status,200);const body=await response.json();
 return {email,password,...body,deps:{apiOrigin:origin.origin,allowHttp:true,request:fetch,readToken:async()=>body.token,clearToken:async()=>{}}};
}
test('S21 real name update persists, invalid image fails separately and email is unchanged',async()=>{
 const user=await account();
 assert.deepEqual(await updateAccountName(user.user.id,'  Updated QA  ',user.deps),{kind:'saved',fullName:'Updated QA'});
 const form=new FormData();form.append('file',new Blob(['invalid-image'],{type:'image/png'}),'avatar.png');
 assert.deepEqual(await uploadAccountAvatar(user.user.id,{size:13,type:'image/png',body:form},user.deps),{kind:'error',error:'rejected'});
 const profile=await fetch(new URL('/api/users/profile',origin),{headers:{Authorization:`Bearer ${user.token}`}});
 assert.equal(profile.status,200);const actual=await profile.json();assert.equal(actual.fullName,'Updated QA');assert.equal(actual.email,user.email);
});
test('S22/S24 real setup, cancel, wrong purpose, enable and disable retain server ownership',async()=>{
 const user=await account();
 assert.deepEqual(await getAccountSecurity(user.deps),{kind:'security',enabled:false});
 const challenge=await issueAccountChallenge({purpose:'two-factor',enabled:true},user.deps);assert.equal(challenge.kind,'challenge');
 assert.deepEqual(await getAccountSecurity(user.deps),{kind:'security',enabled:false},'Issuing/cancelling never enables 2FA');
 const code=await codeFor(user.email,'Mã bật xác thực hai lớp AgriAI');
 assert.deepEqual(await verifyLoginOtp(challenge.challengeId,code,{...user.deps,saveToken:async()=>assert.fail('Setup code is not a login code')}),{kind:'error',error:'invalid-code'});
 assert.deepEqual(await verifyAccountTwoFactor({enabled:true,challengeId:challenge.challengeId,code},user.deps),{kind:'verified'});
 assert.deepEqual(await getAccountSecurity(user.deps),{kind:'security',enabled:true});
 const disable=await issueAccountChallenge({purpose:'two-factor',enabled:false},user.deps);assert.equal(disable.kind,'challenge');
 assert.deepEqual(await getAccountSecurity(user.deps),{kind:'security',enabled:true},'Cancelling disable retains enabled');
 const disableCode=await codeFor(user.email,'Mã tắt xác thực hai lớp AgriAI');
 assert.deepEqual(await verifyAccountTwoFactor({enabled:false,challengeId:disable.challengeId,code:disableCode},user.deps),{kind:'verified'});
 assert.deepEqual(await getAccountSecurity(user.deps),{kind:'security',enabled:false});
});
test('S23 real password-change OTP accepts the five fields, revokes sessions and permits only the new password',async()=>{
 const user=await account();const challenge=await issueAccountChallenge({purpose:'password-change'},user.deps);assert.equal(challenge.kind,'challenge');
 assert.deepEqual(await issueAccountChallenge({purpose:'password-change',challengeId:challenge.challengeId},user.deps),{kind:'error',error:'rate-limited'});
 const code=await codeFor(user.email,'Mã đổi mật khẩu AgriAI');
 assert.deepEqual(await changeAccountPassword({currentPassword:user.password,newPassword:'ReplacementQa!456',confirmPassword:'ReplacementQa!456',verificationChallengeId:challenge.challengeId,verificationCode:code},user.deps),{kind:'password-changed'});
 assert.equal((await fetch(new URL('/api/users/profile',origin),{headers:{Authorization:`Bearer ${user.token}`}})).status,401);
 const auth={...user.deps,saveToken:async()=>{}};
 assert.equal((await submitLogin({email:user.email,password:user.password},auth)).kind,'error');
 assert.equal((await submitLogin({email:user.email,password:'ReplacementQa!456'},auth)).kind,'authenticated');
});
