import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Linking, Text, View } from 'react-native';
import { ActionButton } from '@/components/ui/ActionButton';
import { StatePanel } from '@/components/ui/StatePanel';
import { SupportScreen, supportStyles as styles } from './SupportScreen';

type Permission = { granted: boolean; canAskAgain: boolean; accessPrivileges?: string };
type Permissions = { camera: Permission; photos: Permission };
function permissionLabel(value: Permission) {
  if (value.accessPrivileges === 'limited') return 'Chỉ ảnh được chọn';
  if (value.granted) return 'Đã cho phép';
  return value.canAskAgain ? 'Chưa cho phép' : 'Đã từ chối, mở cài đặt để thay đổi';
}

export function DeviceSettingsScreen() {
  const [permissions, setPermissions] = useState<Permissions | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const locked = useRef(false);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    try {
      const [camera, photos] = await Promise.all([ImagePicker.getCameraPermissionsAsync(), ImagePicker.getMediaLibraryPermissionsAsync()]);
      if (active.current && current === generation.current) { setPermissions({ camera, photos }); setError(''); }
    } catch { if (active.current && current === generation.current) setError('Không thể đọc quyền thiết bị. Vui lòng thử lại.'); }
  }, []);
  useFocusEffect(useCallback(() => {
    active.current = true;
    void refresh();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { active.current = false; generation.current++; subscription.remove(); };
  }, [refresh]));

  async function request(kind: 'camera' | 'photos') {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError('');
    try {
      if (kind === 'camera') await ImagePicker.requestCameraPermissionsAsync();
      else await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (active.current) await refresh();
    } catch { if (active.current) setError('Không thể yêu cầu quyền. Bạn có thể mở cài đặt hệ thống.'); }
    finally { locked.current = false; if (active.current) setBusy(false); }
  }
  async function openSettings() {
    try { await Linking.openSettings(); }
    catch { if (active.current) setError('Không thể mở cài đặt. Vui lòng mở Cài đặt trên điện thoại.'); }
  }
  const requestCamera = () => { void request('camera'); };
  const requestPhotos = () => { void request('photos'); };
  return <SupportScreen title="Cài đặt">
    <Text style={styles.body}>Quản lý quyền để chụp hoặc chọn ảnh lá cây. Quyền truy cập do hệ điều hành kiểm soát.</Text>
    {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {!permissions && !error && <StatePanel kind="loading" title="Đang kiểm tra quyền" message="Vui lòng chờ…" />}
    {permissions && (['camera', 'photos'] as const).map(kind => <View key={kind} style={styles.row}>
      <Text accessibilityRole="header" style={styles.heading}>{kind === 'camera' ? 'Máy ảnh' : 'Ảnh trên thiết bị'}</Text>
      <Text accessibilityLiveRegion="polite" style={styles.body}>{permissionLabel(permissions[kind])}</Text>
      {!permissions[kind].granted && permissions[kind].canAskAgain && <ActionButton
        label={kind === 'camera' ? 'Cấp quyền camera' : 'Cấp quyền ảnh'} variant="secondary" disabled={busy} onPress={kind === 'camera' ? requestCamera : requestPhotos} />}
    </View>)}
    {error && <ActionButton label="Thử lại" variant="secondary" disabled={busy} onPress={() => void refresh()} />}
    <ActionButton label="Mở cài đặt hệ thống" variant="secondary" disabled={busy} onPress={() => void openSettings()} />
    <Text style={styles.caption}>Nếu quyền ảnh bị giới hạn, ứng dụng chỉ truy cập những ảnh bạn cho phép. Bạn có thể thay đổi quyền bất cứ lúc nào trong cài đặt hệ thống.</Text>
  </SupportScreen>;
}
