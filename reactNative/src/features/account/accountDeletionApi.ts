import { apiOrigin, authorized, type AccountDependencies } from './accountApi.ts';

export type DeletionReceipt = { requestId:string; challengeId:string; statusToken:string; userId:string; origin:string };
type Failure = {kind:'error'|'invalid'|'unavailable'|'storage-error'|'pending'|'failed'|'expired'};
export type DeletionOutcome = Failure | {kind:'completed'};
const base='/api/users/account-deletion';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const error={kind:'error'} as const;
function object(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object';}
function valid(receipt:DeletionReceipt,deps:AccountDependencies){
  return uuid.test(receipt.requestId)&&uuid.test(receipt.challengeId)&&/^[0-9a-f]{64}$/.test(receipt.statusToken)
    &&receipt.origin===apiOrigin(deps.apiOrigin,deps.allowHttp===true)&&!!receipt.userId;
}

export async function deletionCapability(deps:AccountDependencies):Promise<{kind:'available'}|Failure>{
 const result=await authorized(deps,async({request})=>{
  const response=await request(base);
  if(response.status===404)return {kind:'unavailable'} as const;
  if(response.status!==200)return error;
  const body:unknown=await response.json();
  if(!object(body)||body.available!==true||body.retentionPolicy!=='anonymized-history'||body.reauthentication!=='email-otp')return {kind:'unavailable'} as const;
  return {kind:'available'} as const;
 });
 return result.kind==='available'||result.kind==='unavailable'?result:error;
}

export async function issueDeletion(userId:string,deps:AccountDependencies):Promise<{kind:'issued';receipt:DeletionReceipt}|Failure>{
 const result=await authorized(deps,async({request,origin})=>{
  const response=await request(base+'/code','POST');
  if(response.status!==200)return error;
  const body:unknown=await response.json();
  if(!object(body)||body.retentionPolicy!=='anonymized-history')return error;
  const receipt={requestId:body.requestId,challengeId:body.challengeId,statusToken:body.statusToken,userId,origin} as DeletionReceipt;
  return valid(receipt,deps)?{kind:'issued' as const,receipt}:error;
 });
 return result.kind==='issued'?result:error;
}

export async function resendDeletion(receipt:DeletionReceipt,deps:AccountDependencies):Promise<{kind:'resent';challengeId:string}|Failure>{
 if(!valid(receipt,deps))return {kind:'invalid'};
 const result=await authorized(deps,async({request})=>{
  const response=await request(base+'/code/resend','POST',{requestId:receipt.requestId,challengeId:receipt.challengeId});
  if(response.status!==200)return error;
  const body:unknown=await response.json();
  return object(body)&&typeof body.challengeId==='string'&&uuid.test(body.challengeId)&&body.challengeId!==receipt.challengeId
   ?{kind:'resent' as const,challengeId:body.challengeId}:error;
 });
 return result.kind==='resent'?result:error;
}

// This request remains usable after deletion revokes the access token.
export async function deletionStatus(receipt:DeletionReceipt,deps:AccountDependencies):Promise<DeletionOutcome>{
 if(!valid(receipt,deps))return error;
 const controller=new AbortController();
 const cancel=()=>controller.abort();
 deps.signal?.addEventListener('abort',cancel,{once:true});
 const timer=setTimeout(cancel,deps.timeoutMs??10000);
 try{
  if(deps.signal?.aborted)return error;
  const response=await deps.request(receipt.origin+base+'/'+receipt.requestId,{method:'GET',
   headers:{Accept:'application/json','X-Deletion-Receipt':receipt.statusToken},
   signal:controller.signal,credentials:'omit',redirect:'error',cache:'no-store'});
  if(controller.signal.aborted)return error;
  if(response.status===404)return {kind:'expired'};
  if(response.status!==200)return error;
  const body:unknown=await response.json();
  return object(body)&&body.retentionPolicy==='anonymized-history'&&['completed','pending','failed'].includes(String(body.state))
   ?{kind:body.state as 'completed'|'pending'|'failed'}:error;
 }catch{return error;}
 finally{clearTimeout(timer);deps.signal?.removeEventListener('abort',cancel);}
}

export async function confirmDeletion(receipt:DeletionReceipt,code:string,acknowledgedImpact:boolean,
 save:(receipt:DeletionReceipt)=>Promise<void>,deps:AccountDependencies):Promise<DeletionOutcome>{
 if(!valid(receipt,deps)||!acknowledgedImpact||!/^[0-9]{8}$/.test(code))return {kind:'invalid'};
 try{await save(receipt);}catch{return {kind:'storage-error'};}
 const result=await authorized(deps,async({request})=>{
  const response=await request(base,'POST',{requestId:receipt.requestId,challengeId:receipt.challengeId,code,acknowledgedImpact:true});
  if(response.status===204)return {kind:'completed'} as const;
  if(response.status===400||response.status===409||response.status===404)return {kind:'invalid'} as const;
  return error;
 });
 if(result.kind==='completed'||result.kind==='invalid')return result;
 return deletionStatus(receipt,deps);
}
