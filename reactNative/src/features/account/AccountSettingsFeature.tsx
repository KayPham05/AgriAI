import { fetch } from 'expo/fetch';
import { File } from 'expo-file-system';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { AccountSettingsScreen, type AccountSection, type AvatarSelection } from '@/features/account/screens/AccountSettingsScreen';
import { useStartupSession } from '@/features/auth/StartupSession';
import { sessionToken } from '@/lib/storage/sessionToken';
import { AccountDeletionFeature } from '@/features/account/AccountDeletionFeature';

async function selectAvatar():Promise<AvatarSelection|null> {
  const selected=await launchImageLibraryAsync({mediaTypes:['images'],allowsMultipleSelection:false,allowsEditing:false,quality:1,exif:false});
  if(selected.canceled)return null;
  const asset=selected.assets[0];
  const file=new File(asset.uri);
  const body=new FormData();
  const type=asset.mimeType??file.type;
  body.append('file',file,asset.fileName??(type==='image/png'?'avatar.png':'avatar.jpg'));
  return {size:file.size,type,body};
}

export function AccountSettingsFeature() {
  const router=useRouter();
  const params=useLocalSearchParams();
  const hasFocused=useRef(false);
  const [focusVersion,setFocusVersion]=useState(0);
  useFocusEffect(useCallback(()=>{
    // A native stack keeps prior screens mounted. Recreate their state on return.
    if(hasFocused.current)setFocusVersion(previous=>previous+1);
    hasFocused.current=true;
  },[]));
  const {session,clearSession,startAuthenticatedSession}=useStartupSession();
  const userId=session.status==='user'?session.userId:null;
  const section:AccountSection=['edit','security','password','two-factor','delete'].includes(String(params.section))&&typeof params.section==='string'
    ?params.section as AccountSection:'security';
  const dependencies=useMemo(()=>({...sessionToken,request:fetch,apiOrigin:process.env.EXPO_PUBLIC_API_URL,allowHttp:__DEV__}),[]);
  const onSessionInvalid=useCallback((reason:'expired'|'unsupported')=>{
    if(userId)void clearSession(userId,reason).then(cleared=>{if(cleared)router.replace('/account');});
  },[clearSession,router,userId]);
  const onPasswordChanged=useCallback(async()=>{
    if(!userId)return false;
    const cleared=await clearSession(userId,'password-changed');
    if(cleared)router.replace('/login');
    return cleared;
  },[clearSession,router,userId]);
  if(!userId)return null;
  if(section==='delete')return <AccountDeletionFeature/>;
  return <AccountSettingsScreen key={`${userId}:${section}:${focusVersion}`} section={section} userId={userId} dependencies={dependencies}
    selectAvatar={selectAvatar} onSessionInvalid={onSessionInvalid} onPasswordChanged={onPasswordChanged}
    onNameSaved={fullName=>startAuthenticatedSession({userId,fullName})}
    onBack={()=>router.canGoBack()?router.back():router.replace('/account')}
    onNavigate={next=>next==='delete'?router.push('/account-deletion'):router.push({pathname:'/account-settings',params:{section:next}})}/>;
}
