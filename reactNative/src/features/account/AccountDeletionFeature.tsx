import { fetch } from 'expo/fetch';
import { useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { AccountDeletionScreen } from '@/features/account/screens/AccountDeletionScreen';
import { useStartupSession } from '@/features/auth/StartupSession';
import { sessionToken } from '@/lib/storage/sessionToken';
import { deletionReceipt } from '@/lib/storage/deletionReceipt';

export function AccountDeletionFeature(){
 const router=useRouter();
 const {session,clearSession}=useStartupSession();
 const userId=session.status==='user'?session.userId:null;
 const request=useCallback(async(url:string,init:RequestInit)=>{
  const response=await fetch(url,init);
  // A revoked session must not keep protected views alive. The separately
  // persisted receipt remains available from Guest even if this was a lost
  // deletion acknowledgement rather than an ordinary expired session.
  if(response.status===401&&userId&&await clearSession(userId,'expired'))router.replace('/account');
  return response;
 },[userId,clearSession,router]);
 const dependencies=useMemo(()=>({...sessionToken,request,apiOrigin:process.env.EXPO_PUBLIC_API_URL,allowHttp:__DEV__}),[request]);
 const onCompleted=useCallback(async(ownerId:string)=>{
  if(session.status==='guest')return true;
  if(session.status!=='user'||session.userId!==ownerId)return false;
  const cleared=await clearSession(ownerId,'account-deleted');
  if(cleared)router.replace('/account');
  return cleared;
 },[session,clearSession,router]);
 if(session.status!=='guest'&&session.status!=='user')return null;
 return <AccountDeletionScreen key={userId??'guest'} userId={userId} dependencies={dependencies} storage={deletionReceipt}
  onCompleted={onCompleted} onBack={()=>router.replace('/account')}/>;
}
