import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '@/theme/tokens';

const tabs = [
  {id:'home',label:'Trang chủ',icon:require('../../../assets/account/home.png')},
  {id:'catalog',label:'Tra cứu',icon:require('../../../assets/account/catalog.png')},
  {id:'diagnosis',label:'Chẩn đoán',icon:require('../../../assets/account/camera.png')},
  {id:'history',label:'Lịch sử',icon:require('../../../assets/account/history.png')},
  {id:'account',label:'Tài khoản',icon:require('../../../assets/account/account.png')},
] as const;

export function AppTabs({ selected, onHome, onAccount, busy = false }: {
  selected:'home'|'account'; onHome?:()=>void; onAccount?:()=>void; busy?:boolean;
}) {
  return <SafeAreaView edges={['bottom']} style={styles.surface}>
    <View style={styles.bar}>
      {tabs.map(tab=>{
        const active=selected===tab.id;
        const action=tab.id==='home'?onHome:tab.id==='account'?onAccount:undefined;
        const disabled=busy||(!active&&!action);
        return <Pressable key={tab.id} accessibilityRole="tab" accessibilityLabel={tab.label}
          accessibilityHint={!active&&!action?'Chức năng chưa sẵn sàng.':undefined}
          accessibilityState={{selected:active,disabled}} disabled={disabled} onPress={action}
          style={({pressed})=>[styles.tab,disabled&&styles.disabled,pressed&&styles.pressed]}>
          <View style={[styles.iconBox,active&&styles.activeIcon,tab.id==='diagnosis'&&styles.capture]}>
            <Image source={tab.icon} accessible={false} style={styles.icon}/>
          </View>
          <Text style={[styles.label,active&&styles.activeLabel]}>{tab.label}</Text>
          <View style={[styles.marker,active&&styles.activeMarker]}/>
        </Pressable>;
      })}
    </View>
  </SafeAreaView>;
}

const styles=StyleSheet.create({
  surface:{backgroundColor:theme.colors.surface,paddingHorizontal:theme.spacing.sm,paddingTop:theme.spacing.sm},
  bar:{width:'100%',maxWidth:theme.layout.contentMaxWidth,alignSelf:'center',flexDirection:'row',backgroundColor:theme.colors.primaryPressed,borderRadius:theme.radius.media,paddingVertical:theme.spacing.xs},
  tab:{flex:1,minWidth:theme.layout.touchMin,minHeight:theme.account.tabMinHeight,alignItems:'center',justifyContent:'center',gap:theme.spacing.xs},
  iconBox:{width:theme.account.tabIconWidth,minHeight:theme.account.tabIconHeight,borderRadius:theme.radius.input,alignItems:'center',justifyContent:'center'},
  icon:{width:theme.account.tabIconSize,height:theme.account.tabIconSize,resizeMode:'contain'},
  activeIcon:{backgroundColor:theme.colors.primary},capture:{backgroundColor:theme.colors.accent},
  label:{...theme.typography.label,textAlign:'center',color:theme.colors.secondary,alignSelf:'stretch'},
  activeLabel:{color:theme.colors.onPrimary},disabled:{opacity:theme.account.disabledOpacity},pressed:{opacity:theme.account.pressedOpacity},
  marker:{height:theme.account.markerHeight,width:theme.spacing.control,borderRadius:theme.account.markerRadius},
  activeMarker:{backgroundColor:theme.colors.accent},
});
