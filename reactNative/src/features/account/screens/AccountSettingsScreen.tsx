import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '@/components/ui/ActionButton';
import { TomatoPillButton } from '@/components/ui/TomatoPillButton';
import { useNavigationSwipe } from '@/components/navigation/SwipeNavigation';
import { DeleteAccountPreview } from '@/features/account/screens/DeleteAccountPreview';
import {
  loadAccount, updateAccountName, uploadAccountAvatar, getAccountSecurity,
  issueAccountChallenge, verifyAccountTwoFactor, changeAccountPassword,
  type AccountDependencies, type AccountProfile, type SettingsFailure,
} from '@/features/account/accountApi';
import { theme } from '@/theme/tokens';
import { tomatoGlass } from '@/theme/tomatoGlass';

const tg = tomatoGlass.colors;

export type AccountSection = 'edit' | 'security' | 'password' | 'two-factor' | 'delete';
export type AvatarSelection = {size:number;type:string;body:FormData};
type Props = {
  section:AccountSection; userId:string; dependencies:AccountDependencies;
  selectAvatar:()=>Promise<AvatarSelection|null>;
  onBack:()=>void; onNavigate:(section:AccountSection)=>void; onNameSaved:(name:string)=>void;
  onSessionInvalid:(reason:'expired'|'unsupported')=>void;
  onPasswordChanged:()=>Promise<boolean>;
};
const titles:Record<AccountSection,string> = {edit:'Thông tin cá nhân',security:'Bảo mật tài khoản',password:'Đổi mật khẩu','two-factor':'Xác minh hai bước',delete:'Xóa tài khoản'};
const messages = {
  network:'Không kết nối được. Kiểm tra mạng rồi thử lại.', timeout:'Kết nối quá thời gian chờ. Hãy kiểm tra lại trạng thái trước khi thử lại.',
  service:'Chưa thể hoàn tất yêu cầu. Vui lòng thử lại.', storage:'Không thể xóa phiên trên thiết bị. Vui lòng thử lại.',
  rejected:'Thông tin hoặc mã xác minh không hợp lệ, hoặc mã đã hết hạn. Kiểm tra lại rồi thử lại.',
  conflict:'Trạng thái đã thay đổi. Quay lại để tải trạng thái mới.',
  'rate-limited':'Bạn yêu cầu quá nhanh. Vui lòng đợi rồi thử lại.',
};
function failureMessage(result:SettingsFailure):string {
  if(result.kind==='invalid')return result.message;
  if(result.kind==='error')return messages[result.error];
  if(result.kind==='cancelled')return '';
  return 'Phiên không còn khả dụng. Vui lòng đăng nhập lại.';
}

function Field({testID,label,value,onChange,secure=false,code=false,disabled=false,helper}: {
  testID?:string;label:string;value:string;onChange:(value:string)=>void;secure?:boolean;code?:boolean;disabled?:boolean;helper?:string;
}) {
  const [visible,setVisible]=useState(false);
  const [focused,setFocused]=useState(false);
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <View style={[styles.inputRow,focused&&styles.focused]}>
      <TextInput testID={testID} accessibilityLabel={label} accessibilityHint={helper} value={value} editable={!disabled}
        onChangeText={onChange} secureTextEntry={secure&&!visible} autoCapitalize="none" autoCorrect={false}
        autoComplete={code?'one-time-code':secure?(label==='Mật khẩu hiện tại'?'current-password':'new-password'):'name'}
        textContentType={code?'oneTimeCode':secure?'password':'name'} keyboardType={code?'number-pad':'default'}
        onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)} style={styles.input}/>
      {secure&&<Pressable accessibilityRole="button" accessibilityLabel={`${visible?'Ẩn':'Hiện'} ${label.toLowerCase()}`}
        accessibilityState={{disabled}} disabled={disabled} onPress={()=>setVisible(previous=>!previous)} style={styles.eye}>
        <Image accessible={false} source={require('../../../../assets/login/eye.png')} style={styles.icon}/>
      </Pressable>}
    </View>
    {helper&&<Text style={styles.caption}>{helper}</Text>}
  </View>;
}

function Page({section,onBack,children,footer}: {section:AccountSection;onBack:()=>void;children:ReactNode;footer?:ReactNode}) {
  const swipeBack = useNavigationSwipe('back', onBack);
  return <SafeAreaView testID="account-settings-screen" style={styles.page} {...swipeBack}>
    <View style={styles.header}>
      <Pressable testID="account-settings-back-button" accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} style={styles.back}>
        <Image accessible={false} source={require('../../../../assets/login/back.png')} style={styles.icon}/>
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>{titles[section]}</Text>
    </View>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS==='ios'?'padding':undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View style={[styles.content, section==='password' && styles.passwordCard]}>{children}</View>
      </ScrollView>
      {footer&&<View style={styles.footer}><View style={styles.footerContent}>{footer}</View></View>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export function AccountSettingsScreen({section,userId,dependencies,selectAvatar,onBack,onNavigate,onNameSaved,onSessionInvalid,onPasswordChanged}:Props) {
  const [profile,setProfile]=useState<AccountProfile>();
  const [name,setName]=useState('');
  const [enabled,setEnabled]=useState<boolean|null>(null);
  const [desired,setDesired]=useState<boolean|null>(null);
  const [challenge,setChallenge]=useState<string>();
  const [code,setCode]=useState('');
  const [currentPassword,setCurrentPassword]=useState('');
  const [newPassword,setNewPassword]=useState('');
  const [confirmation,setConfirmation]=useState('');
  const [error,setError]=useState('');
  const [avatarError,setAvatarError]=useState('');
  const [notice,setNotice]=useState('');
  const [avatarNotice,setAvatarNotice]=useState('');
  const [resetRequired,setResetRequired]=useState(false);
  const [verified,setVerified]=useState(false);
  const [pending,setPending]=useState<readonly string[]>(()=>['edit','security','two-factor'].includes(section)?['load']:[]);
  const requests=useRef(new Map<string,AbortController>());
  const mounted=useRef(true);
  useEffect(()=>{
    mounted.current=true;
    const active=requests.current;
    return ()=>{mounted.current=false;for(const controller of active.values())controller.abort();active.clear();};
  },[]);

  const run=useCallback(async <T,>(key:string,operation:(deps:AccountDependencies)=>Promise<T>):Promise<T|undefined>=>{
    if(requests.current.has(key))return;
    const controller=new AbortController();requests.current.set(key,controller);
    setPending(previous=>[...previous,key]);
    try {
      const result=await operation({...dependencies,signal:controller.signal});
      if(controller.signal.aborted||!mounted.current)return;
      if(result&&typeof result==='object'&&'kind' in result&&(result.kind==='expired'||result.kind==='unsupported'))onSessionInvalid(result.kind);
      return result;
    } finally {
      requests.current.delete(key);
      if(mounted.current)setPending(previous=>previous.filter(value=>value!==key));
    }
  },[dependencies,onSessionInvalid]);
  const refresh=useCallback(async()=>{
    setError('');
    if(section==='edit') {
      const result=await run('load',deps=>loadAccount(userId,deps));
      if(result?.kind==='loaded'){setProfile(result.profile);setName(result.profile.fullName);}
      else if(result)setError(failureMessage(result));
    } else if(section==='security'||section==='two-factor') {
      const result=await run('load',getAccountSecurity);
      if(result?.kind==='security'){setEnabled(result.enabled);setDesired(previous=>previous??!result.enabled);}
      else if(result)setError(failureMessage(result));
    }
  },[run,section,userId]);
  useEffect(()=>{
    if(section!=='edit'&&section!=='security'&&section!=='two-factor')return;
    const controller=new AbortController();
    requests.current.set('load',controller);
    const deps={...dependencies,signal:controller.signal};
    const operation=section==='edit'?loadAccount(userId,deps):getAccountSecurity(deps);
    void operation.then(result=>{
      if(controller.signal.aborted)return;
      if(result.kind==='loaded'){setProfile(result.profile);setName(result.profile.fullName);}
      else if(result.kind==='security'){setEnabled(result.enabled);setDesired(previous=>previous??!result.enabled);}
      else {
        if(result.kind==='expired'||result.kind==='unsupported')onSessionInvalid(result.kind);
        setError(failureMessage(result));
      }
      requests.current.delete('load');
      setPending(previous=>previous.filter(value=>value!=='load'));
    });
    return ()=>controller.abort();
  },[dependencies,section,userId,onSessionInvalid]);
  const busy=pending.length>0;
  const challengeBusy=busy||verified||resetRequired;

  async function saveName() {
    setError('');setNotice('');
    const result=await run('name',deps=>updateAccountName(userId,name,deps));
    if(result?.kind==='saved') {
      setName(result.fullName);setProfile(previous=>previous?{...previous,fullName:result.fullName}:previous);
      onNameSaved(result.fullName);setNotice('Đã lưu tên.');
    } else if(result)setError(failureMessage(result));
  }
  async function changeAvatar() {
    setAvatarError('');setAvatarNotice('');
    const result=await run('avatar',async deps=>{
      try {const selected=await selectAvatar();return selected&&!deps.signal?.aborted?uploadAccountAvatar(userId,selected,deps):undefined;}
      catch {return {kind:'invalid' as const,message:'Không mở được ảnh. Kiểm tra quyền truy cập thư viện ảnh rồi thử lại.'};}
    });
    if(result?.kind==='uploaded') {
      setAvatarNotice('Đã tải ảnh lên.');
      const updated=await run('avatar',deps=>loadAccount(userId,deps));
      if(updated?.kind==='loaded')setProfile(updated.profile);
      else if(updated)setAvatarError('Ảnh đã tải lên nhưng chưa đọc lại được ảnh. Quay lại để tải lại.');
    } else if(result)setAvatarError(`Ảnh đại diện: ${failureMessage(result)}`);
  }
  async function issue(resend=false) {
    setError('');setNotice('');
    const result=await run('challenge',deps=>issueAccountChallenge(section==='password'
      ?{purpose:'password-change',challengeId:resend?challenge:undefined}
      :{purpose:'two-factor',enabled:desired===true,challengeId:resend?challenge:undefined},deps));
    if(result?.kind==='challenge'){setChallenge(result.challengeId);setCode('');setNotice('Đã gửi mã xác minh đến email của bạn.');}
    else if(result)setError(failureMessage(result));
  }
  async function finishPassword() {
    const cleared=await onPasswordChanged();
    if(!cleared&&mounted.current)setError('Mật khẩu đã đổi nhưng chưa xóa được phiên trên thiết bị. Hãy thử kết thúc phiên lại.');
  }
  async function verify() {
    if(!challenge)return;
    setError('');setNotice('');
    if(section==='password') {
      const result=await run('verify',deps=>changeAccountPassword({currentPassword,newPassword,confirmPassword:confirmation,
        verificationChallengeId:challenge,verificationCode:code},deps));
      if(result?.kind==='password-changed') {
        setCurrentPassword('');setNewPassword('');setConfirmation('');setCode('');setChallenge(undefined);setResetRequired(true);
        await finishPassword();
      } else if(result)setError(failureMessage(result));
    } else {
      const result=await run('verify',deps=>verifyAccountTwoFactor({enabled:desired===true,challengeId:challenge,code},deps));
      if(result?.kind==='verified') {
        setChallenge(undefined);setCode('');setVerified(true);setEnabled(null);
        const status=await run('status',getAccountSecurity);
        if(status?.kind==='security') {
          setEnabled(status.enabled);
          if(status.enabled===desired)setNotice(`Đã xác nhận ${status.enabled?'bật':'tắt'} 2FA.`);
          else setError('Trạng thái máy chủ đã thay đổi. Quay lại để kiểm tra.');
        } else if(status)setError('Đã xác minh nhưng chưa tải lại được trạng thái. Quay lại để kiểm tra.');
      } else if(result)setError(failureMessage(result));
    }
  }

  const initialLoading=pending.includes('load')||pending.includes('status');
  const canEdit=section==='edit'&&Boolean(profile);
  return <Page section={section} onBack={onBack} footer={canEdit?<ActionButton testID="account-save-name-button" label="Lưu tên" onPress={saveName} busy={pending.includes('name')}/>:undefined}>
    {initialLoading&&<ActivityIndicator accessibilityLabel="Đang tải" color={theme.colors.primary}/>}
    {error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {notice&&<Text accessibilityLiveRegion="polite" style={styles.body}>{notice}</Text>}
    {!initialLoading&&((section==='edit'&&!profile)||((section==='security'||section==='two-factor')&&enabled===null))
      &&<ActionButton label="Thử lại" onPress={()=>void refresh()}/>}
    {canEdit&&profile&&<>
      <View style={styles.avatarRow}>
        {profile.avatarUri?<Image source={{uri:profile.avatarUri}} accessibilityLabel="Ảnh đại diện của bạn" style={styles.avatar}
          onError={()=>setProfile(previous=>previous?{...previous,avatarUri:null,avatarUnavailable:true}:previous)}/>
          :<View style={styles.initials}><Text style={styles.title}>{profile.fullName.trim().split(/\s+/).slice(-2).map(word=>Array.from(word)[0]).join('').toUpperCase()}</Text></View>}
        <View style={styles.avatarActions}><Text style={styles.subtitle}>Ảnh đại diện</Text><Text style={styles.caption}>JPEG hoặc PNG · Tối đa 15 MiB</Text>
          <ActionButton label="Đổi ảnh" variant="secondary" onPress={changeAvatar} busy={pending.includes('avatar')}/></View>
      </View>
      {pending.includes('avatar')&&<View accessibilityRole="progressbar" accessibilityLabel="Đang tải ảnh đại diện"><ActivityIndicator color={theme.colors.primary}/><Text style={styles.caption}>Đang xử lý ảnh đại diện…</Text></View>}
      {avatarNotice&&<Text accessibilityLiveRegion="polite" style={styles.body}>{avatarNotice}</Text>}
      {avatarError&&<Text accessibilityRole="alert" style={styles.error}>{avatarError}</Text>}
      <Field testID="account-name-input" label="Họ và tên" value={name} onChange={setName} disabled={pending.includes('name')} helper="Từ 1 đến 60 ký tự."/>
      <View style={styles.field}><Text style={styles.label}>Email</Text><View style={styles.readonly}><Text selectable style={styles.body}>{profile.email}</Text></View><Text style={styles.caption}>Địa chỉ email chỉ đọc.</Text></View>
    </>}
    {(section==='security'||section==='two-factor')&&enabled!==null&&<>
      <Text style={styles.subtitle}>Xác minh hai bước qua email</Text>
      <Text accessibilityLiveRegion="polite" style={styles.body}>{enabled?'Đang bật':'Đang tắt'}</Text>
      {section==='security'&&<>
        <ActionButton label={enabled?'Tắt 2FA':'Bật 2FA'} variant="secondary" onPress={()=>onNavigate('two-factor')} busy={busy}/>
        <ActionButton label="Đổi mật khẩu" onPress={()=>onNavigate('password')}/>
        <Text style={styles.caption}>Nếu bạn chỉ đăng nhập bằng Google và chưa có mật khẩu, chức năng đổi mật khẩu hiện tại chưa hỗ trợ tài khoản của bạn.</Text>
        <Text style={styles.caption}>Kiểm tra khả dụng, đọc tác động và xác minh email trước khi xóa tài khoản.</Text>
        <ActionButton label="Xóa tài khoản" variant="secondary" onPress={()=>onNavigate('delete')}/>
      </>}
    </>}
    {section==='password'&&!resetRequired&&<>
      <Text style={styles.body}>Xác minh bằng mã email. Đổi mật khẩu thành công sẽ kết thúc các phiên đăng nhập và yêu cầu đăng nhập lại.</Text>
      <Field label="Mật khẩu hiện tại" value={currentPassword} onChange={setCurrentPassword} secure disabled={busy}/>
      <Field label="Mật khẩu mới" value={newPassword} onChange={setNewPassword} secure disabled={busy} helper="Ít nhất 6 ký tự, khác mật khẩu hiện tại; tối đa 72 byte UTF-8."/>
      <Field label="Nhập lại mật khẩu mới" value={confirmation} onChange={setConfirmation} secure disabled={busy}/>
    </>}
    {((section==='password'&&!resetRequired)||(section==='two-factor'&&enabled!==null&&!verified))&&<>
      {section==='two-factor'&&<Text style={styles.body}>Nhập mã email để xác nhận {desired?'bật':'tắt'} 2FA. Quay lại sẽ hủy thao tác trên thiết bị và giữ nguyên trạng thái máy chủ.</Text>}
      {!challenge?(section==='password'?<TomatoPillButton label="Gửi mã xác minh" onPress={()=>void issue()} busy={challengeBusy}/>:<ActionButton label="Gửi mã xác minh" onPress={()=>void issue()} busy={challengeBusy}/>):<>
        <Field label="Mã xác minh 8 số" value={code} onChange={value=>setCode(value.replace(/[^0-9]/g,'').slice(0,8))} code disabled={challengeBusy}/>
        {section==='password'
          ?<TomatoPillButton label="Đổi mật khẩu" onPress={code.length===8?()=>void verify():undefined} busy={challengeBusy}/>
          :<ActionButton label={`Xác nhận ${desired?'bật':'tắt'} 2FA`} onPress={code.length===8?()=>void verify():undefined} busy={challengeBusy}/>}
        {section==='password'
          ?<TomatoPillButton label="Gửi lại mã" variant="secondary" onPress={()=>void issue(true)} busy={challengeBusy}/>
          :<ActionButton label="Gửi lại mã" variant="secondary" onPress={()=>void issue(true)} busy={challengeBusy}/>}
      </>}
      {section==='password'?<TomatoPillButton label="Hủy" variant="secondary" onPress={onBack}/>:<ActionButton label="Hủy" variant="ghost" onPress={onBack}/>}
    </>}
    {resetRequired&&<TomatoPillButton label="Kết thúc phiên và đăng nhập lại" onPress={()=>void finishPassword()}/>}
    {section==='delete'&&<DeleteAccountPreview/>}
  </Page>;
}

const styles=StyleSheet.create({
  flex:{flex:1},page:{flex:1,backgroundColor:tg.authCanvas},
  header:{flexDirection:'row',alignItems:'center',paddingHorizontal:theme.spacing.gutter,paddingBottom:theme.spacing.sm,gap:theme.spacing.sm},
  back:{minWidth:theme.layout.touchMin,minHeight:theme.layout.touchMin,justifyContent:'center',alignItems:'center'},
  icon:{width:theme.login.iconSize,height:theme.login.iconSize,resizeMode:'contain',tintColor:tg.ink},
  title:{fontSize:26,lineHeight:32,fontWeight:'700',color:tg.inkWarm,flexShrink:1},
  scroll:{flexGrow:1,paddingHorizontal:theme.spacing.md,paddingTop:theme.spacing.control,paddingBottom:theme.spacing.lg},
  content:{width:'100%',maxWidth:theme.layout.contentMaxWidth,alignSelf:'center',gap:theme.spacing.md},
  passwordCard:{backgroundColor:tg.card,borderColor:tg.cardBorder,borderWidth:1,borderRadius:18,padding:theme.spacing.gutter},
  footer:{backgroundColor:tg.card,borderTopWidth:StyleSheet.hairlineWidth,borderColor:tg.cardBorder,paddingHorizontal:theme.spacing.gutter,paddingVertical:theme.spacing.control},
  footerContent:{width:'100%',maxWidth:theme.layout.contentMaxWidth,alignSelf:'center'},
  body:{...theme.typography.body,color:tg.mutedWarm},caption:{...theme.login.caption,color:tg.mutedWarm},
  subtitle:{...theme.typography.subtitle,color:tg.inkWarm},label:{fontSize:16,lineHeight:20,fontWeight:'600',color:tg.ink},
  error:{...theme.typography.body,color:theme.colors.error},field:{gap:6},
  inputRow:{flexDirection:'row',alignItems:'center',minHeight:50,borderWidth:1,borderColor:tg.inputBorder,borderRadius:12,backgroundColor:tg.card},
  focused:{borderColor:tg.crimson,borderWidth:1.5},input:{fontSize:16,lineHeight:22,color:tg.ink,flex:1,minWidth:0,padding:12,minHeight:50},
  eye:{minWidth:theme.layout.touchMin,minHeight:theme.layout.touchMin,alignItems:'center',justifyContent:'center'},
  readonly:{backgroundColor:tg.tabRail,borderWidth:1,borderColor:tg.inputBorder,borderRadius:12,padding:12,minHeight:50},
  avatarRow:{flexDirection:'row',alignItems:'center',gap:theme.spacing.control},avatarActions:{flex:1,minWidth:0,gap:theme.spacing.xs},
  avatar:{width:theme.account.editAvatarSize,height:theme.account.editAvatarSize,borderRadius:theme.radius.pill},
  initials:{width:theme.account.editAvatarSize,minHeight:theme.account.editAvatarSize,borderRadius:theme.radius.pill,backgroundColor:tg.tabRail,alignItems:'center',justifyContent:'center'},
});
