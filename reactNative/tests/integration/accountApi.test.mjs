import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { loadAccount, signOutAccount } from '../../src/features/account/accountApi.ts';
import { submitLogin } from '../../src/features/auth/submitLogin.ts';

const origin=new URL(process.env.AGRI_ACCOUNT_API_URL);
assert.equal(origin.origin,'http://127.0.0.1:15066','Use only the isolated QA API');
const db=process.env.AGRI_ACCOUNT_QA_DB;
assert.match(db,/^agri-recovery-[0-9a-f]{8}-db$/,'Never mutate the project database');

async function register(){
 const email=`account-${randomUUID()}@example.test`,password='AccountQa!1234';
 const response=await fetch(new URL('/api/auth/register',origin),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,fullName:'Account QA'}),signal:AbortSignal.timeout(10000)});
 assert.equal(response.status,200);
 const body=await response.json();
 return {email,password,...body};
}

test('real profile and logout contracts revoke the session and clear the local secret',async()=>{
 const user=await register();let token=user.token;const calls=[];
 const deps={apiOrigin:origin.origin,allowHttp:true,readToken:async()=>token,clearToken:async()=>{token=null;},request:async(url,init)=>{calls.push({url,method:init.method});return fetch(url,init);}};
 const profile=await loadAccount(user.user.id,deps);
 assert.equal(profile.kind,'loaded');assert.equal(profile.profile.email,user.email);assert.equal(profile.profile.fullName,'Account QA');
 assert.equal(profile.profile.avatarUri,null);
 const unauthenticated=await fetch(new URL('/api/users/profile',origin));
 assert.equal(unauthenticated.status,401);
 const missingAvatar=await fetch(new URL('/api/users/avatar/foreign.png',origin),{headers:{Authorization:`Bearer ${token}`}});
 assert.equal(missingAvatar.status,404);
 assert.deepEqual(await signOutAccount(deps),{kind:'signed-out',serverConfirmed:true});
 assert.equal(token,null);
 assert.equal((await fetch(new URL('/api/users/profile',origin),{headers:{Authorization:`Bearer ${user.token}`}})).status,401);
 const before=calls.length;
 assert.deepEqual(await loadAccount(user.user.id,deps),{kind:'expired'});
 assert.equal(calls.length,before,'Guest never dispatches the profile request');
 assert.deepEqual(calls.map(c=>c.method),['GET','POST'],'Read-only account never sends PUT');
});

test('a real Admin response never authenticates the mobile client or exposes a loaded account',async()=>{
 const user=await register();
 assert.match(user.user.id,/^[0-9a-f-]{36}$/i);
 // This role fixture belongs only to the tmpfs QA PostgreSQL container above.
 execFileSync('docker',['exec',db,'psql','-U','qa','-d','recovery_qa','-v','ON_ERROR_STOP=1','-c',`UPDATE users SET role='Admin' WHERE id='${user.user.id}';`]);
 const response=await fetch(new URL('/api/auth/login',origin),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password:user.password})});
 assert.equal(response.status,200);const admin=await response.json();assert.equal(admin.user.role,'Admin');
 const deps={apiOrigin:origin.origin,allowHttp:true,request:fetch,readToken:async()=>admin.token,clearToken:async()=>{}};
 assert.deepEqual(await loadAccount(user.user.id,deps),{kind:'unsupported'});
 assert.deepEqual(await submitLogin({email:user.email,password:user.password},{...deps,saveToken:async()=>assert.fail('Never persist an Admin session')}),{kind:'error',error:'unsupported-account'});
 await signOutAccount(deps);
});
