import { useState } from 'react';
import { Image, Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '@/components/ui/ActionButton';
import { registrationTerms } from '@/features/auth/registrationTerms';
import { theme } from '@/theme/tokens';
import { SupportScreen, supportStyles as styles } from './SupportScreen';

const topics = [
  { title: 'Chẩn đoán một ảnh lá cây', body: 'Mở Chẩn đoán, chụp hoặc chọn một ảnh lá cây. Kiểm tra ảnh xem trước rồi gửi để nhận kết quả. Nếu cần thay ảnh, chọn lại trước khi gửi.' },
  { title: 'Khách và tài khoản đăng nhập', body: 'Bạn có thể xem danh mục công khai khi chưa đăng nhập. Đăng nhập để sử dụng lịch sử, hồ sơ nông nghiệp và thông báo riêng của tài khoản.' },
  { title: 'Tra cứu cây, bệnh và tài liệu', body: 'Mở Tra cứu rồi chọn Cây trồng, Bệnh và tình trạng, Thuốc hoặc Tài liệu. Mở một mục để xem nội dung, mối liên hệ và nguồn tham khảo khi có.' },
  { title: 'Khi không tải được nội dung', body: 'Kiểm tra kết nối mạng rồi bấm Thử lại trên màn hình lỗi. Nếu camera hoặc ảnh bị từ chối quyền, mở Cài đặt trong Tài khoản để kiểm tra quyền thiết bị.' },
  { title: 'Dữ liệu và quyền riêng tư', body: 'Khi bạn gửi ảnh để chẩn đoán, ảnh được chuyển đến máy chủ để phân tích. Kết quả lượt khách có thời hạn lưu vào tài khoản. Kết quả đã lưu vào lịch sử được quản lý trong tài khoản. Bạn có thể thay đổi quyền camera hoặc thư viện ảnh trong Cài đặt thiết bị và quản lý yêu cầu xóa tài khoản trong Bảo mật. Mục lưu từ Tra cứu chỉ lưu mã cây và tình trạng ngay trên thiết bị.' },
] as const;

const supportEmail = process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();
const hasSupportEmail = Boolean(supportEmail && /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(supportEmail));
const feedbackBody = 'Màn hình gặp lỗi:\nThao tác đã thực hiện:\nKết quả mong đợi:\nKết quả thực tế:';

function Disclosure({ testID, title, expanded, onPress }: { testID?: string; title: string; expanded: boolean; onPress: () => void }) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded }}
    style={helpStyles.disclosure} onPress={onPress}>
    <Text style={[styles.heading, helpStyles.label]}>{title}</Text>
    <Image accessible={false} source={require('../../../assets/account/chevron.png')}
      style={[styles.icon, expanded && helpStyles.expanded]} />
  </Pressable>;
}

export function HelpScreen() {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [terms, setTerms] = useState(false);
  const [contactError, setContactError] = useState(false);
  async function openFeedback() {
    setContactError(false);
    try {
      if (hasSupportEmail) {
        await Linking.openURL(`mailto:${supportEmail}?subject=${encodeURIComponent('Phản hồi AgriAI')}&body=${encodeURIComponent(feedbackBody)}`);
      } else {
        await Share.share({ title: 'Phản hồi AgriAI', message: feedbackBody });
      }
    } catch { setContactError(true); }
  }
  return <SupportScreen title="Trợ giúp">
    <Text style={styles.body}>Hướng dẫn sử dụng AgriAI và điều khoản hiện hành trong ứng dụng.</Text>
    <View>{topics.map((topic, index) => <View key={topic.title} style={styles.row}>
      <Disclosure testID={`help-topic-${index}`} title={topic.title} expanded={expanded === topic.title}
        onPress={() => setExpanded(value => value === topic.title ? null : topic.title)} />
      {expanded === topic.title && <Text style={styles.body}>{topic.body}</Text>}
    </View>)}</View>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>Liên hệ hỗ trợ</Text>
      <Text style={styles.body}>{hasSupportEmail ? 'Mở email để soạn phản hồi.' : 'Soạn mô tả lỗi và chọn nơi chia sẻ với nhóm hỗ trợ của bạn.'}</Text>
      <ActionButton label="Soạn phản hồi" variant="secondary" onPress={() => void openFeedback()} />
      {contactError && <Text accessibilityRole="alert" style={styles.body}>Chưa mở được chức năng phản hồi. Vui lòng thử lại.</Text>}
    </View>
    <Text style={styles.body}>Kết quả chẩn đoán chỉ mang tính hỗ trợ tham khảo, không thay thế ý kiến chuyên gia.</Text>
    <View style={styles.row}><Disclosure testID="help-terms-toggle" title="Điều khoản sử dụng AgriAI" expanded={terms} onPress={() => setTerms(value => !value)} /></View>
    {terms && registrationTerms.map(section => <View key={section.title} style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>{section.title}</Text>
      {section.paragraphs.map(paragraph => <Text key={paragraph} style={styles.body}>{paragraph}</Text>)}
    </View>)}
  </SupportScreen>;
}

const helpStyles = StyleSheet.create({
  disclosure: { minHeight: theme.layout.touchMin, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.control },
  label: { flex: 1 },
  expanded: { transform: [{ rotate: '90deg' }] },
});
