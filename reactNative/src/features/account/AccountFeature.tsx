import { fetch } from 'expo/fetch';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { loadAccount, type AccountResult } from '@/features/account/accountApi';
import { loadAccountOverview, type AccountOverview } from '@/features/account/loadAccountOverview';
import { AccountScreen } from '@/features/account/screens/AccountScreen';
import { useStartupSession } from '@/features/auth/StartupSession';
import { useRealtimeVersion } from '@/features/realtime/RealtimeEventsProvider';
import { sessionToken } from '@/lib/storage/sessionToken';

function MemberAccount({userId,embedded}:{userId:string;embedded:boolean}) {
  const router=useRouter();
  const {clearSession,signOut,isEndingSession,signOutError}=useStartupSession();
  const accountVersion = useRealtimeVersion('account');
  const predictionsVersion = useRealtimeVersion('predictions');
  const profilesVersion = useRealtimeVersion('profiles');
  const [state,setState]=useState<AccountResult|{kind:'loading'}>({kind:'loading'});
  const [overview, setOverview] = useState<AccountOverview>();
  const activeRequest=useRef<AbortController|null>(null);
  const refresh=useCallback(()=>{
    void accountVersion;
    void predictionsVersion;
    void profilesVersion;
    activeRequest.current?.abort();
    const controller=new AbortController();
    activeRequest.current=controller;
    setState({kind:'loading'});
    const deps = { ...sessionToken, request: fetch, apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__, signal: controller.signal };
    void loadAccount(userId, deps)
      .then(async result=>{
        if(controller.signal.aborted)return;
        if(result.kind==='expired'||result.kind==='unsupported') {
          setState(result);
          const cleared=await clearSession(userId,result.kind==='expired'?'expired':'unsupported');
          // Stack.Protected removes private history when the provider changes to Guest.
          if(cleared)router.replace('/account');
          else if(!controller.signal.aborted)setState({kind:'error',error:'storage'});
        } else {
          setState(result);
          if (result.kind === 'loaded') {
            void loadAccountOverview(deps).then((data) => {
              if (!controller.signal.aborted) setOverview(data);
            });
          }
        }
      });
    return ()=>activeRequest.current?.abort();
  },[userId,clearSession,router,accountVersion,predictionsVersion,profilesVersion]);
  useFocusEffect(refresh);
  const logout=async()=>{if(await signOut())router.replace('/');};
  return <AccountScreen guest={false} state={state} overview={overview} notice={null} onRetry={()=>{refresh();}}
    onLogout={()=>void logout()} busy={isEndingSession} logoutError={signOutError}
    onHome={embedded?undefined:()=>router.replace('/(tabs)/home')} onLogin={()=>{}} onRegister={()=>{}}
    onOpenStat={stat=>router.push(stat==='scans'?'/(tabs)/history':stat==='saved'?'/catalog/saved':'/profiles')}
    onHelp={()=>router.push('/help')}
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
    onDeletionStatus={()=>router.push('/account-deletion')}
    onLogin={()=>authenticate('login')} onRegister={()=>authenticate('register')}/>;
}
