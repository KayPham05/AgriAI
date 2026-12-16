import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '@/components/ui/ActionButton';
import { theme } from '@/theme/tokens';

type PreviewState = 'confirm' | 'submitting' | 'failure' | 'completed';
const titles:Record<PreviewState,string> = {
  confirm:'Xem trước xác nhận',submitting:'Xem trước đang gửi',failure:'Xem trước lỗi',completed:'Xem trước hoàn tất',
};
const retentionNotice = 'Phương án khi chức năng khả dụng: Lịch sử chẩn đoán sẽ được giữ dưới dạng ẩn danh. Ảnh riêng và thông tin nhận diện sẽ được xóa; lịch sử sẽ không còn liên kết với tài khoản của bạn.';

/** Visual states only: no endpoint, session mutation, or simulated deletion action. */
export function DeleteAccountPreview({previewState}:{previewState?:PreviewState}) {
  const state=__DEV__?previewState:undefined;
  if(!state)return <View style={styles.content}>
    <Text style={styles.body}>Máy chủ chưa hỗ trợ xóa tài khoản. Khi chức năng khả dụng, bạn sẽ được thông báo rõ tác động trước khi xác nhận.</Text>
    <Text style={styles.body}>{retentionNotice}</Text>
    <ActionButton label="Xóa tài khoản" accessibilityHint="Chức năng xóa tài khoản chưa khả dụng."/>
  </View>;
  return <View style={styles.content}>
    <Text accessibilityRole="header" style={styles.title}>{titles[state]}</Text>
    <Text style={styles.body}>Bản xem trước giao diện. Không có tài khoản nào được xóa.</Text>
    <View style={styles.section}>
      <Text style={styles.label}>Tài khoản, ảnh và lịch sử</Text>
      <Text style={styles.body}>{retentionNotice}</Text>
    </View>
    <View accessibilityRole="checkbox" accessibilityLabel="Xác nhận đã hiểu tác động" accessibilityState={{checked:false,disabled:true}} style={styles.section}>
      <Text style={styles.label}>Xác nhận đã hiểu tác động</Text><Text style={styles.caption}>Chưa thể xác nhận khi máy chủ chưa hỗ trợ xóa tài khoản.</Text>
    </View>
    <View style={styles.section}><Text style={styles.label}>Xác minh lại tài khoản</Text>
      <Text style={styles.caption}>Phương thức xác minh sẽ theo hợp đồng backend; bản xem trước không thu thập mật khẩu hoặc mã OTP.</Text></View>
    {state==='submitting'&&<View accessibilityRole="progressbar" accessibilityLabel="Minh họa đang gửi" style={styles.section}>
      <ActivityIndicator color={theme.colors.error}/><Text style={styles.body}>Minh họa tiến trình. Không có yêu cầu xóa được gửi.</Text>
    </View>}
    {state==='failure'&&<Text accessibilityRole="alert" style={styles.error}>Minh họa lỗi: chưa hoàn tất yêu cầu. Tài khoản vẫn được giữ.</Text>}
    {state==='completed'&&<Text accessibilityLiveRegion="polite" style={styles.body}>Minh họa trạng thái hoàn tất; không phản ánh kết quả backend.</Text>}
    <ActionButton label="Xóa tài khoản" busy={state==='submitting'} accessibilityHint="Chỉ xem trước; thao tác xóa luôn bị khóa."/>
  </View>;
}

const styles=StyleSheet.create({
  content:{gap:theme.spacing.lg},section:{gap:theme.spacing.sm},
  title:{...theme.typography.subtitle,color:theme.colors.text},body:{...theme.typography.body,color:theme.colors.text},
  label:{...theme.typography.bodyStrong,color:theme.colors.text},caption:{...theme.login.caption,color:theme.colors.textMuted},
  error:{...theme.typography.body,color:theme.colors.error},
});
