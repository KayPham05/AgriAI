import { fetch } from 'expo/fetch';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { loadAccount, type AccountResult } from '@/features/account/accountApi';
import { AccountScreen } from '@/features/account/screens/AccountScreen';
import { useStartupSession } from '@/features/auth/StartupSession';
import { sessionToken } from '@/lib/storage/sessionToken';

function MemberAccount({userId,embedded}:{userId:string;embedded:boolean}) {
  const router=useRouter();
  const {clearSession,signOut,isEndingSession,signOutError}=useStartupSession();
  const [state,setState]=useState<AccountResult|{kind:'loading'}>({kind:'loading'});
  const activeRequest=useRef<AbortController|null>(null);
  const refresh=useCallback(()=>{
    activeRequest.current?.abort();
    const controller=new AbortController();
    activeRequest.current=controller;
    setState({kind:'loading'});
    void loadAccount(userId,{...sessionToken,request:fetch,apiOrigin:process.env.EXPO_PUBLIC_API_URL,allowHttp:__DEV__,signal:controller.signal})
      .then(async result=>{
        if(controller.signal.aborted)return;
        if(result.kind==='expired'||result.kind==='unsupported') {
          setState(result);
          const cleared=await clearSession(userId,result.kind==='expired'?'expired':'unsupported');
          // Stack.Protected removes private history when the provider changes to Guest.
          if(cleared)router.replace('/account');
          else if(!controller.signal.aborted)setState({kind:'error',error:'storage'});
        } else setState(result);
      });
    return ()=>activeRequest.current?.abort();
  },[userId,clearSession,router]);
  useFocusEffect(refresh);
  const logout=async()=>{if(await signOut())router.replace('/account');};
  return <AccountScreen guest={false} state={state} notice={null} onRetry={()=>{refresh();}}
    onLogout={()=>void logout()} busy={isEndingSession} logoutError={signOutError}
    onHome={embedded?undefined:()=>router.replace('/(tabs)/home')} onLogin={()=>{}} onRegister={()=>{}}
    availableDestinations={['edit-account','security','profiles','notifications','settings','help']}
    onSettings={()=>router.push('/device-settings')} onHelp={()=>router.push('/help')}
    onOpenDestination={destination=>destination==='notifications'?router.push('/notifications'):destination==='profiles'?router.push('/profiles'):
      router.push({pathname:'/account-settings',params:{section:destination==='edit-account'?'edit':'security'}})}/>;
}

export function AccountFeature({embedded=false}:{embedded?:boolean} = {}) {
  const router=useRouter();
  const {session,guestNotice}=useStartupSession();
  if(session.status==='user')return <MemberAccount key={session.userId} userId={session.userId} embedded={embedded}/>;
  if(session.status!=='guest')return null;
  const authenticate=(mode:'login'|'register')=>router.push({pathname:'/login',params:{returnTo:embedded?'/(tabs)/account':'account',mode}});
  return <AccountScreen guest notice={guestNotice} onHome={embedded?undefined:()=>router.replace('/')}
    onSettings={()=>router.push('/device-settings')} onHelp={()=>router.push('/help')}
    onDeletionStatus={()=>router.push('/account-deletion')}
    onLogin={()=>authenticate('login')} onRegister={()=>authenticate('register')}/>;
}
