import { useState } from 'react';
import { ActivityIndicator, Image, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { ActionButton } from '@/components/ui/ActionButton';
import { AppTabs } from '@/components/ui/AppTabs';
import { Box } from '@/components/ui/box';
import { Card } from '@/components/ui/card';
import { Heading } from '@/components/ui/heading';
import { HStack } from '@/components/ui/hstack';
import { Pressable } from '@/components/ui/pressable';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { ScrollView } from '@/components/ui/scroll-view';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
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
  return <VStack space="xs">
    <HStack space="md" className="items-center">
      {profile.avatarUri&&profile.avatarUri!==failedUri
        ?<Image source={{uri:profile.avatarUri}} accessibilityRole="image" accessibilityLabel="Ảnh đại diện của bạn"
          style={styles.avatar} onError={()=>setFailedUri(profile.avatarUri)}/>
        :<Box className="w-16 h-16 rounded-full bg-secondary items-center justify-center">
          <Text size="lg" bold className="text-secondary-foreground">{initials}</Text>
        </Box>}
      <VStack space="xs" className="flex-1 min-w-0">
        <Text size="lg" bold className="text-foreground">{profile.fullName}</Text>
        <Text selectable accessibilityLabel={`Email: ${profile.email}`} size="xs" className="text-muted-foreground">{profile.email}</Text>
      </VStack>
    </HStack>
    {(profile.avatarUnavailable||failedUri)&&<Text size="xs" className="text-muted-foreground">Chưa tải được ảnh đại diện.</Text>}
  </VStack>;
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
  return <SafeAreaView edges={['top','left','right']}>
    <StatusBar style="dark"/>
    <Box className="px-5 pt-2 pb-2">
      <Heading size="2xl" bold className="text-foreground min-h-12">Tài khoản</Heading>
    </Box>
    <ScrollView style={{flex:1}} contentContainerStyle={{flexGrow:1}} keyboardShouldPersistTaps="handled">
      <Box className="w-full max-w-[640px] self-center px-5 pt-3 pb-28">
      <VStack space="lg">
        {guest?<>
          {notice&&<Text accessibilityRole={notice==='signed-out'?'text':'alert'} accessibilityLiveRegion="polite" size="md" className="text-foreground">{notices[notice]}</Text>}
          <Card variant="outline" size="md">
            <VStack space="md">
              <HStack space="md" className="items-center">
                <Image source={require('../../../../assets/account/guest-user.png')} accessible={false} style={styles.smallIcon}/>
                <Text size="lg" bold className="text-foreground flex-1">Bạn đang dùng với tư cách khách</Text>
              </HStack>
              <Text size="md" className="text-muted-foreground">Đăng nhập để quản lý thông tin và lưu các lần chẩn đoán.</Text>
              <ActionButton label="Đăng nhập" onPress={onLogin}/>
              {onDeletionStatus&&<ActionButton label="Kiểm tra yêu cầu xóa tài khoản" variant="ghost" onPress={onDeletionStatus}/>}
              <ActionButton label="Đăng ký" variant="secondary" onPress={onRegister}/>
            </VStack>
          </Card>
        </>:<>
          {loading?<VStack space="md" className="items-center p-6"><ActivityIndicator color={theme.colors.primary}/>
            <Text accessibilityLiveRegion="polite" size="md" className="text-muted-foreground">{busy?'Đang đăng xuất…':'Đang tải tài khoản…'}</Text></VStack>
            :loaded?<Card variant="outline" size="md"><Avatar profile={loaded}/></Card>
              :error?<Card variant="outline" size="md"><VStack space="md"><Text accessibilityRole="alert" size="md" className="text-destructive">{error}</Text>
                <ActionButton label="Thử lại" onPress={onRetry}/></VStack></Card>:null}
          {logoutError&&!busy&&<Text accessibilityRole="alert" size="md" className="text-destructive">{errors.storage}</Text>}
        </>}
        {(guest||loaded)&&!busy&&<VStack space="md">
          <Card variant="outline" size="sm" className="p-0 overflow-hidden">
            {destinations.filter(item=>!guest||item.public).map(item=><Pressable key={item.id}
              accessibilityRole="button" accessibilityLabel={item.title}
              accessibilityHint={destinationAction(item.id)?item.subtitle:'Chức năng chưa sẵn sàng.'}
              accessibilityState={{disabled:!destinationAction(item.id)}}
              disabled={!destinationAction(item.id)}
              onPress={destinationAction(item.id)}
              className="min-h-[72px] flex-row items-center px-4 py-2 gap-3 border-b border-border active:bg-muted">
              <VStack space="xs" className="flex-1 min-w-0">
                <Text size="md" bold className="text-foreground">{item.title}</Text>
                <Text size="xs" className="text-muted-foreground">{item.subtitle}</Text>
              </VStack>
              <Image source={require('../../../../assets/account/chevron.png')} accessible={false} style={styles.smallIcon}/>
            </Pressable>)}
          </Card>
          {!guest&&<ActionButton label="Đăng xuất" variant="ghost" onPress={onLogout} busy={busy}/>}
        </VStack>}
        {!guest&&(!loaded||busy)&&<ActionButton label="Đăng xuất" variant="ghost" onPress={onLogout} busy={busy}/>}
      </VStack>
      </Box>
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
