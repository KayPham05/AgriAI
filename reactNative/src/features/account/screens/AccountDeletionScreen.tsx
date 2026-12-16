import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '@/components/ui/ActionButton';
import { useNavigationSwipe } from '@/components/navigation/SwipeNavigation';
import type { AccountDependencies } from '@/features/account/accountApi';
import { confirmDeletion, deletionCapability, deletionStatus, issueDeletion, resendDeletion,
  type DeletionReceipt, type DeletionOutcome } from '@/features/account/accountDeletionApi';
import { theme } from '@/theme/tokens';

export type ReceiptStorage={read:()=>Promise<DeletionReceipt|null>;save:(receipt:DeletionReceipt)=>Promise<void>;clear:()=>Promise<void>};
type Props={userId:string|null;dependencies:AccountDependencies;storage:ReceiptStorage;
 onCompleted:(userId:string)=>Promise<boolean>;onBack:()=>void};
const notice='Ảnh riêng, hồ sơ và thông tin nhận diện sẽ bị xóa. Mọi phiên đăng nhập sẽ kết thúc. Lịch sử chẩn đoán được giữ dưới dạng ẩn danh và không còn liên kết với tài khoản của bạn.';
const messages:Record<DeletionOutcome['kind'],string>={
 completed:'',invalid:'Mã hoặc yêu cầu chưa hợp lệ. Kiểm tra mã 8 số; nếu mã đã hết hạn, hãy gửi lại. Ảnh đang tải lên hoặc dữ liệu ảnh cần đối soát cũng có thể ngăn việc xóa.',
 error:'Chưa xác nhận xóa hoàn tất. Giữ biên nhận và kiểm tra lại khi có mạng; một số ảnh có thể đã được gỡ.',
 pending:'Chưa xác nhận xóa hoàn tất. Bạn có thể kiểm tra lại biên nhận trước khi thử tiếp.',
 failed:'Chưa xóa tài khoản. Một số ảnh có thể đã được gỡ. Bạn có thể gửi lại mã để thử lại.',
 expired:'Biên nhận không còn khả dụng. Chưa thể xác nhận tài khoản đã xóa; hãy kiểm tra với bộ phận hỗ trợ.',
 unavailable:'Máy chủ chưa bật chức năng xóa tài khoản.',
 'storage-error':'Không lưu được biên nhận an toàn trên thiết bị. Chưa gửi yêu cầu xóa. Hãy thử lại.',
};

export function AccountDeletionScreen({userId,dependencies,storage,onCompleted,onBack}:Props){
 const [available,setAvailable]=useState(false);
 const [receipt,setReceipt]=useState<DeletionReceipt|null>(null);
 const [ack,setAck]=useState(false);
 const [code,setCode]=useState('');
 const [busy,setBusy]=useState(true);
 const [error,setError]=useState('');
 const [completed,setCompleted]=useState(false);
 const [finishRequired,setFinishRequired]=useState(false);
 const [blocked,setBlocked]=useState(false);
 const [loadVersion,setLoadVersion]=useState(0);
 const active=useRef(true);
 const locked=useRef(false);
 const controller=useRef(new AbortController());
 const latest=useRef({dependencies,storage,onCompleted});
 useEffect(()=>{latest.current={dependencies,storage,onCompleted};});

 async function finish(value:DeletionReceipt){
  setCompleted(true);setError('');setFinishRequired(true);
  try{
   if(!await latest.current.onCompleted(value.userId))throw Error('Session cleanup unavailable');
   await latest.current.storage.clear();
   if(active.current)setFinishRequired(false);
  }catch{if(active.current)setError('Tài khoản đã xóa nhưng chưa dọn xong phiên trên thiết bị. Vui lòng thử lại.');}
 }
 async function apply(outcome:DeletionOutcome,value:DeletionReceipt){
  if(!active.current)return;
  if(outcome.kind==='completed')await finish(value);
  else setError(messages[outcome.kind]);
 }
 useEffect(()=>{
  active.current=true;controller.current=new AbortController();
  const signal=controller.current.signal;
  void(async()=>{
   try{
    const value=await latest.current.storage.read();
    if(signal.aborted)return;
    if(value){
     if(userId&&value.userId!==userId){setBlocked(true);setError('Biên nhận thuộc tài khoản khác. Hãy đăng xuất để kiểm tra yêu cầu trước.');return;}
     setReceipt(value);
     const outcome=await deletionStatus(value,{...latest.current.dependencies,signal});
     await apply(outcome,value);
     if(userId&&outcome.kind!=='completed'&&outcome.kind!=='expired'&&!signal.aborted){
      const capability=await deletionCapability({...latest.current.dependencies,signal});
      if(!signal.aborted)setAvailable(capability.kind==='available');
     }
    }else if(userId){
     const result=await deletionCapability({...latest.current.dependencies,signal});
     if(signal.aborted)return;
     setAvailable(result.kind==='available');
     if(result.kind!=='available')setError(result.kind==='unavailable'?messages.unavailable:'Không tải được thông tin xóa tài khoản. Hãy thử lại.');
    }else setError('Không có biên nhận xóa tài khoản trên thiết bị này.');
   }catch{if(!signal.aborted){setBlocked(true);setError('Không đọc được biên nhận an toàn. Chưa gửi yêu cầu xóa.');}}
   finally{if(!signal.aborted)setBusy(false);}
  })();
  return()=>{active.current=false;controller.current.abort();};
  // Each owner gets a fresh screen from AccountDeletionFeature's key.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[userId,loadVersion]);

 async function run(operation:()=>Promise<void>){
  if(locked.current)return;locked.current=true;setBusy(true);setError('');
  try{await operation();}catch{if(active.current)setError(messages.error);}
  finally{locked.current=false;if(active.current)setBusy(false);}
 }
 const deps=()=>({...latest.current.dependencies,signal:controller.current.signal});
 const issue=()=>run(async()=>{
  if(!userId||!ack)return;
  const result=await issueDeletion(userId,deps());
  if(!active.current)return;
  if(result.kind==='issued'){setReceipt(result.receipt);setCode('');}
  else setError('Chưa gửi được mã. Vui lòng đợi trước khi thử lại.');
 });
 const resend=()=>run(async()=>{
  if(!receipt)return;
  const result=await resendDeletion(receipt,deps());
  if(!active.current)return;
  if(result.kind==='resent'){setReceipt({...receipt,challengeId:result.challengeId});setCode('');}
  else setError('Chưa gửi lại được mã. Vui lòng đợi trước khi thử lại; mã cũ không được thay thế trên thiết bị.');
 });
 const confirm=()=>run(async()=>{
  if(receipt)await apply(await confirmDeletion(receipt,code,ack,latest.current.storage.save,deps()),receipt);
 });
 const check=()=>run(async()=>{if(receipt)await apply(await deletionStatus(receipt,deps()),receipt);});
 const swipeBack = useNavigationSwipe('back', onBack, !busy);
 return <SafeAreaView style={styles.page} {...swipeBack}>
  <KeyboardAvoidingView style={styles.page} behavior={Platform.OS==='ios'?'padding':undefined}>
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
    <ActionButton label="Quay lại" variant="ghost" onPress={!busy?onBack:undefined}/>
    <Text accessibilityRole="header" style={styles.title}>Xóa tài khoản</Text>
    <Text style={styles.body}>{notice}</Text>
    {busy&&<ActivityIndicator accessibilityLabel="Đang xử lý yêu cầu" color={theme.colors.primary}/>}
    {error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {!busy&&!available&&!receipt&&<ActionButton label="Thử lại" variant="secondary" onPress={()=>{
     setBusy(true);setError('');setBlocked(false);setLoadVersion(previous=>previous+1);
    }}/>}
    {completed?<>
     <Text accessibilityLiveRegion="polite" style={styles.body}>Tài khoản đã được xóa.</Text>
     {finishRequired&&receipt&&<ActionButton label="Dọn phiên trên thiết bị" onPress={!busy?()=>void run(()=>finish(receipt)):undefined}/>}
    </>:<>
     {receipt&&!blocked&&<ActionButton label="Kiểm tra biên nhận" variant="secondary" onPress={!busy?()=>void check():undefined}/>}
     {userId&&available&&!blocked&&<>
      <Pressable accessibilityRole="checkbox" accessibilityLabel="Tôi đã hiểu tác động và đồng ý xóa tài khoản"
       accessibilityState={{checked:ack,disabled:busy}} disabled={busy} onPress={()=>setAck(previous=>!previous)} style={styles.checkbox}>
       <Text style={styles.body}>{ack?'☑':'☐'} Tôi đã hiểu tác động và đồng ý xóa tài khoản</Text>
      </Pressable>
      {!receipt?<ActionButton label="Gửi mã xóa tài khoản" onPress={ack&&!busy?()=>void issue():undefined}/>:<>
       <Text style={styles.body}>Nhập mã riêng 8 chữ số gửi tới email tài khoản. Mã đăng nhập hoặc đổi mật khẩu không dùng được ở đây.</Text>
       <Text style={styles.label}>Mã xóa tài khoản 8 số</Text>
       <TextInput accessibilityLabel="Mã xóa tài khoản 8 số" value={code} editable={!busy} keyboardType="number-pad"
        autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={8} onChangeText={value=>setCode(value.replace(/[^0-9]/g,'').slice(0,8))} style={styles.input}/>
       <ActionButton label="Gửi lại mã xóa tài khoản" variant="secondary" onPress={!busy?()=>void resend():undefined}/>
       <Text style={styles.error}>Xóa vĩnh viễn. Bạn không thể khôi phục tài khoản sau khi hoàn tất.</Text>
       <ActionButton label="Xác nhận xóa vĩnh viễn" onPress={ack&&code.length===8&&!busy?()=>void confirm():undefined}/>
      </>}
     </>}
    </>}
   </ScrollView>
  </KeyboardAvoidingView>
 </SafeAreaView>;
}
const styles=StyleSheet.create({page:{flex:1,backgroundColor:theme.colors.background},
 content:{padding:theme.spacing.lg,gap:theme.spacing.lg,width:'100%',maxWidth:theme.login.formMaxWidth,alignSelf:'center'},
 title:{...theme.typography.title,color:theme.colors.text},body:{...theme.typography.body,color:theme.colors.text},
 label:{...theme.typography.bodyStrong,color:theme.colors.text},error:{...theme.typography.body,color:theme.colors.error},
 checkbox:{paddingVertical:theme.spacing.md,minHeight:theme.layout.touchMin},
 input:{...theme.typography.body,color:theme.colors.text,backgroundColor:theme.colors.surface,borderWidth:1,
  borderColor:theme.colors.border,borderRadius:theme.radius.input,padding:theme.spacing.md,minHeight:theme.layout.touchMin},
});
