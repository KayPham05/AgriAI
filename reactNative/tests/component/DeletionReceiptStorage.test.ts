import { getItemAsync,setItemAsync,deleteItemAsync } from 'expo-secure-store';
import { deletionReceipt } from '@/lib/storage/deletionReceipt';
import { sessionToken } from '@/lib/storage/sessionToken';

jest.mock('expo-secure-store',()=>({getItemAsync:jest.fn(),setItemAsync:jest.fn(),deleteItemAsync:jest.fn(),WHEN_UNLOCKED_THIS_DEVICE_ONLY:7}));
const receipt={requestId:'request',challengeId:'challenge',statusToken:'proof',userId:'owner',origin:'https://api.example.test'};
it('round trips a recovery proof independently from the access token and removes only the receipt',async()=>{
 const values=new Map<string,string>();
 jest.mocked(getItemAsync).mockImplementation(async key=>values.get(key)??null);
 jest.mocked(setItemAsync).mockImplementation(async(key,value)=>{values.set(key,value);});
 jest.mocked(deleteItemAsync).mockImplementation(async key=>{values.delete(key);});
 expect(await deletionReceipt.read()).toBeNull();
 await sessionToken.saveToken('jwt');await deletionReceipt.save(receipt);
 expect(await deletionReceipt.read()).toEqual(receipt);
 await deletionReceipt.clear();expect(await deletionReceipt.read()).toBeNull();expect(await sessionToken.readToken()).toBe('jwt');
 expect(jest.mocked(setItemAsync).mock.calls[1][2]).toEqual({keychainAccessible:7});
});
it.each(['{',JSON.stringify(null),JSON.stringify('proof'),JSON.stringify({}),JSON.stringify({...receipt,userId:1})])('rejects damaged persisted proof without erasing another session: %s',async raw=>{
 jest.mocked(getItemAsync).mockResolvedValue(raw);
 await expect(deletionReceipt.read()).rejects.toThrow();
});
