import { useStartupSession } from '@/features/auth/StartupSession';
import { UserHomeScreen } from '@/features/home/screens/UserHomeScreen';
import { useRouter } from 'expo-router';

export default function HomeRoute() {
  const { session } = useStartupSession();
  const router=useRouter();
  return session.status === 'user'
    ? <UserHomeScreen key={session.userId} fullName={session.fullName} onAccount={()=>router.push('/account')}/>
    : null;
}
