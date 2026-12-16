import type { PhotoQuality } from '@/features/diagnosis/photoQuality';

export const qualityMessages: Record<Exclude<PhotoQuality, 'acceptable'>, { title: string; message: string }> = {
  dark: { title: 'Ảnh quá tối', message: 'Đưa lá ra nơi đủ sáng hoặc bật đèn pin rồi chụp lại.' },
  bright: { title: 'Ảnh bị lóa', message: 'Tránh ánh sáng chiếu trực tiếp vào lá hoặc tắt đèn pin rồi thử lại.' },
  soft: {
    title: 'Ảnh thiếu chi tiết',
    message: 'Đưa máy lại gần, căn vùng nghi bệnh vào giữa khung và giữ máy yên đến khi thấy rõ vân lá.',
  },
  small: {
    title: 'Ảnh có độ phân giải thấp',
    message: 'Chụp lại hoặc chọn ảnh có cạnh ngắn từ 480 px trở lên.',
  },
  unreadable: {
    title: 'Không thể kiểm tra ảnh',
    message: 'Hãy chụp lại hoặc chọn một ảnh JPEG hay PNG khác.',
  },
};

export const unsupportedSpeciesMessage = {
  title: 'Chỉ hỗ trợ lá cà chua',
  message: 'Hãy chụp hoặc chọn một ảnh lá cà chua rõ nét.',
};
