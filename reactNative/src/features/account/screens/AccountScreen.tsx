import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ActionButton } from '@/components/ui/ActionButton';
import { AppTabs } from '@/components/ui/AppTabs';
import type { AccountResult, AccountProfile } from '@/features/account/accountApi';
import type { GuestNotice } from '@/features/auth/StartupSession';
import { theme } from '@/theme/tokens';

export type AccountDestination = 'edit-account'|'security'|'profiles'|'notifications'|'settings'|'help';
const destinations: readonly {id:AccountDestination;title:string;subtitle:string;public?:boolean}[] = [
  {id:'edit-account',title:'Thông tin cá nhân',subtitle:'Tên hiển thị và ảnh đại diện'},
  {id:'security',title:'Bảo mật',subtitle:'Mật khẩu và xác minh hai bước'},
  {id:'profiles',title:'Hồ sơ nông nghiệp',subtitle:'Quản lý hồ sơ đã lưu'},
  {id:'notifications',title:'Thông báo',subtitle:'Xem thông báo của bạn'},
  {id:'settings',title:'Cài đặt',subtitle:'Quyền camera và ảnh',public:true},
  {id:'help',title:'Trợ giúp',subtitle:'Hướng dẫn sử dụng và chính sách',public:true},
];
const notices:Record<GuestNotice,string>={
  'account-deleted':'Tài khoản đã được xóa. Lịch sử chẩn đoán được giữ dưới dạng ẩn danh.',
  expired:'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  unsupported:'Tài khoản này chưa được hỗ trợ trên ứng dụng. Vui lòng dùng tài khoản người dùng.',
  'signed-out':'Bạn đã đăng xuất.',
  'offline-sign-out':'Đã đăng xuất trên thiết bị. Chưa xác nhận thu hồi phiên trên máy chủ.',
  'password-changed':'Mật khẩu đã đổi. Vui lòng đăng nhập lại.',
};
const errors={network:'Không kết nối được. Kiểm tra mạng rồi thử lại.',timeout:'Kết nối quá thời gian chờ. Bạn có thể thử lại.',
  service:'Không thể tải tài khoản. Vui lòng thử lại.',storage:'Không thể xóa phiên trên thiết bị. Vui lòng thử lại.'};
type Props={
  state?:AccountResult|{kind:'loading'}; guest?:boolean; notice?:GuestNotice|null;
  onLogin?:()=>void;onRegister?:()=>void;onHome?:()=>void;
  onSettings?:()=>void;onHelp?:()=>void;
  onRetry?:()=>void;onLogout?:()=>void;busy?:boolean;logoutError?:boolean;
  onOpenDestination?:(destination:AccountDestination)=>void;
  onDeletionStatus?:()=>void;
  availableDestinations?:readonly AccountDestination[];
};

function Avatar({profile}:{profile:AccountProfile}) {
  const [failedUri,setFailedUri]=useState<string|null>(null);
  const initials=profile.fullName.trim().split(/\s+/).slice(-2).map(word=>Array.from(word)[0]).join('').toUpperCase();
  return <>
    <View style={styles.identity}>
      {profile.avatarUri&&profile.avatarUri!==failedUri
        ?<Image source={{uri:profile.avatarUri}} accessibilityRole="image" accessibilityLabel="Ảnh đại diện của bạn"
          style={styles.avatar} onError={()=>setFailedUri(profile.avatarUri)}/>
        :<View style={styles.initials}><Text style={styles.initialsText}>{initials}</Text></View>}
      <View style={styles.identityText}>
        <Text style={styles.name}>{profile.fullName}</Text>
        <Text selectable accessibilityLabel={`Email: ${profile.email}`} style={styles.email}>{profile.email}</Text>
      </View>
    </View>
    {(profile.avatarUnavailable||failedUri)&&<Text style={styles.caption}>Chưa tải được ảnh đại diện.</Text>}
  </>;
}

export function AccountScreen({state,guest=true,notice=null,onLogin,onRegister,onHome,onRetry,onLogout,busy=false,logoutError=false,onOpenDestination,availableDestinations,onDeletionStatus,onSettings,onHelp}:Props = {}) {
  const loaded=state?.kind==='loaded'?state.profile:null;
  const loading=!guest&&(state?.kind==='loading'||busy);
  const error=state?.kind==='error'?errors[state.error]:undefined;
  const destinationAction=(destination:AccountDestination)=>{
    if(destination==='settings'&&onSettings)return onSettings;
    if(destination==='help'&&onHelp)return onHelp;
    return onOpenDestination&&(!availableDestinations||availableDestinations.includes(destination))
      ?()=>onOpenDestination(destination):undefined;
  };
  return <SafeAreaView edges={['top','left','right']} style={styles.screen}>
    <StatusBar style="dark"/>
    <View style={styles.header}><Text accessibilityRole="header" style={styles.title}>Tài khoản</Text></View>
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.content}>
        {guest?<>
          {notice&&<Text accessibilityRole={notice==='signed-out'?'text':'alert'} accessibilityLiveRegion="polite" style={styles.notice}>{notices[notice]}</Text>}
          <View style={styles.card}>
            <View style={styles.identity}>
              <Image source={require('../../../../assets/account/guest-user.png')} accessible={false} style={styles.smallIcon}/>
              <Text style={styles.guestTitle}>Bạn đang dùng với tư cách khách</Text>
            </View>
            <Text style={styles.body}>Đăng nhập để quản lý thông tin và lưu các lần chẩn đoán.</Text>
            <ActionButton label="Đăng nhập" onPress={onLogin}/>
            {onDeletionStatus&&<ActionButton label="Kiểm tra yêu cầu xóa tài khoản" variant="ghost" onPress={onDeletionStatus}/>}
            <ActionButton label="Đăng ký" variant="secondary" onPress={onRegister}/>
          </View>
        </>:<>
          {loading?<View style={styles.loading}><ActivityIndicator color={theme.colors.primary}/>
            <Text accessibilityLiveRegion="polite" style={styles.body}>{busy?'Đang đăng xuất…':'Đang tải tài khoản…'}</Text></View>
            :loaded?<View style={styles.card}><Avatar profile={loaded}/></View>
              :error?<View style={styles.card}><Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                <ActionButton label="Thử lại" onPress={onRetry}/></View>:null}
          {logoutError&&!busy&&<Text accessibilityRole="alert" style={styles.error}>{errors.storage}</Text>}
        </>}
        {(guest||loaded)&&!busy&&<View>
          {destinations.filter(item=>!guest||item.public).map(item=><Pressable key={item.id}
            accessibilityRole="button" accessibilityLabel={item.title}
            accessibilityHint={destinationAction(item.id)?item.subtitle:'Chức năng chưa sẵn sàng.'}
            accessibilityState={{disabled:!destinationAction(item.id)}}
            disabled={!destinationAction(item.id)}
            onPress={destinationAction(item.id)}
            style={({pressed})=>[styles.row,pressed&&styles.rowPressed]}>
            <View style={styles.rowText}><Text style={styles.rowTitle}>{item.title}</Text><Text style={styles.caption}>{item.subtitle}</Text></View>
            <Image source={require('../../../../assets/account/chevron.png')} accessible={false} style={styles.smallIcon}/>
          </Pressable>)}
          {!guest&&<ActionButton label="Đăng xuất" variant="ghost" onPress={onLogout} busy={busy}/>}
        </View>}
        {!guest&&(!loaded||busy)&&<ActionButton label="Đăng xuất" variant="ghost" onPress={onLogout} busy={busy}/>}
      </View>
    </ScrollView>
    {onHome&&<AppTabs selected="account" onHome={onHome} busy={busy}/>}
  </SafeAreaView>;
}

const styles=StyleSheet.create({
  screen:{flex:1,backgroundColor:theme.colors.background},
  header:{paddingHorizontal:theme.spacing.gutter,paddingBottom:theme.spacing.sm},
  title:{...theme.login.header,color:theme.colors.text,minHeight:theme.layout.touchMin},
  scroll:{flexGrow:1,paddingHorizontal:theme.spacing.gutter,paddingTop:theme.spacing.control,paddingBottom:theme.spacing.lg},
  content:{width:'100%',maxWidth:theme.layout.contentMaxWidth,alignSelf:'center',gap:theme.spacing.lg},
  card:{padding:theme.spacing.md,gap:theme.spacing.control,borderWidth:1,borderColor:theme.colors.border,borderRadius:theme.radius.card,backgroundColor:theme.colors.surface},
  identity:{flexDirection:'row',alignItems:'center',gap:theme.spacing.control},identityText:{flex:1,gap:theme.spacing.xs,minWidth:0},
  avatar:{width:theme.account.avatarSize,height:theme.account.avatarSize,borderRadius:theme.radius.pill},
  initials:{width:theme.account.avatarSize,minHeight:theme.account.avatarSize,borderRadius:theme.radius.pill,alignItems:'center',justifyContent:'center',backgroundColor:theme.colors.secondary},
  initialsText:{...theme.typography.subtitle,color:theme.colors.onSecondary},name:{...theme.typography.subtitle,color:theme.colors.text},
  email:{...theme.login.caption,color:theme.colors.textMuted},caption:{...theme.login.caption,color:theme.colors.textMuted},
  body:{...theme.typography.body,color:theme.colors.textMuted},guestTitle:{...theme.typography.subtitle,color:theme.colors.text,flex:1},
  row:{minHeight:theme.account.rowMinHeight,flexDirection:'row',alignItems:'center',paddingVertical:theme.spacing.sm,gap:theme.spacing.control,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:theme.colors.border},
  rowText:{flex:1,minWidth:0,gap:theme.spacing.xs},rowTitle:{...theme.typography.bodyStrong,color:theme.colors.text},
  rowPressed:{backgroundColor:theme.colors.surfaceMuted},smallIcon:{width:theme.login.iconSize,height:theme.login.iconSize,resizeMode:'contain'},
  loading:{gap:theme.spacing.control,alignItems:'center',padding:theme.spacing.lg},error:{...theme.typography.body,color:theme.colors.error},
  notice:{...theme.typography.body,color:theme.colors.text},
});
