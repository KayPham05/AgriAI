import { deleteItemAsync, getItemAsync, setItemAsync, WHEN_UNLOCKED_THIS_DEVICE_ONLY } from 'expo-secure-store';
import type { DeletionReceipt } from '@/features/account/accountDeletionApi';
import type { ReceiptStorage } from '@/features/account/screens/AccountDeletionScreen';

const key='agrivision.account.deletion-receipt';
export const deletionReceipt:ReceiptStorage={
 async read(){
  const text=await getItemAsync(key);
  if(!text)return null;
  const value:unknown=JSON.parse(text);
  if(!value||typeof value!=='object'||!['userId','origin','requestId','challengeId','statusToken']
   .every(field=>field in value&&typeof (value as Record<string,unknown>)[field]==='string'))throw Error('Invalid deletion receipt');
  return value as DeletionReceipt;
 },
 save:value=>setItemAsync(key,JSON.stringify(value),{keychainAccessible:WHEN_UNLOCKED_THIS_DEVICE_ONLY}),
 clear:()=>deleteItemAsync(key),
};
