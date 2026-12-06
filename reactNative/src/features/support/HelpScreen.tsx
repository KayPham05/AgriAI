import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { registrationTerms } from '@/features/auth/registrationTerms';
import { theme } from '@/theme/tokens';
import { SupportScreen, supportStyles as styles } from './SupportScreen';

const topics = [
  { title: 'Chẩn đoán một ảnh lá cây', body: 'Mở Chẩn đoán, chụp hoặc chọn một ảnh lá cây. Kiểm tra ảnh xem trước rồi gửi để nhận kết quả. Nếu cần thay ảnh, chọn lại trước khi gửi.' },
  { title: 'Khách và tài khoản đăng nhập', body: 'Bạn có thể xem danh mục công khai khi chưa đăng nhập. Đăng nhập để sử dụng lịch sử, hồ sơ nông nghiệp và thông báo riêng của tài khoản.' },
  { title: 'Tra cứu cây, bệnh và tài liệu', body: 'Mở Tra cứu rồi chọn Cây trồng, Bệnh và tình trạng, Thuốc hoặc Tài liệu. Mở một mục để xem nội dung, mối liên hệ và nguồn tham khảo khi có.' },
  { title: 'Khi không tải được nội dung', body: 'Kiểm tra kết nối mạng rồi bấm Thử lại trên màn hình lỗi. Nếu camera hoặc ảnh bị từ chối quyền, mở Cài đặt trong Tài khoản để kiểm tra quyền thiết bị.' },
] as const;

function Disclosure({ title, expanded, onPress }: { title: string; expanded: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded }}
    style={helpStyles.disclosure} onPress={onPress}>
    <Text style={[styles.heading, helpStyles.label]}>{title}</Text>
    <Image accessible={false} source={require('../../../assets/account/chevron.png')}
      style={[styles.icon, expanded && helpStyles.expanded]} />
  </Pressable>;
}

export function HelpScreen() {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [terms, setTerms] = useState(false);
  return <SupportScreen title="Trợ giúp">
    <Text style={styles.body}>Hướng dẫn sử dụng AgriAI và điều khoản hiện hành trong ứng dụng.</Text>
    <View>{topics.map(topic => <View key={topic.title} style={styles.row}>
      <Disclosure title={topic.title} expanded={expanded === topic.title}
        onPress={() => setExpanded(value => value === topic.title ? null : topic.title)} />
      {expanded === topic.title && <Text style={styles.body}>{topic.body}</Text>}
    </View>)}</View>
    <Text style={styles.body}>Kết quả chẩn đoán chỉ mang tính hỗ trợ tham khảo, không thay thế ý kiến chuyên gia.</Text>
    <View style={styles.row}><Disclosure title="Điều khoản sử dụng AgriAI" expanded={terms} onPress={() => setTerms(value => !value)} /></View>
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
