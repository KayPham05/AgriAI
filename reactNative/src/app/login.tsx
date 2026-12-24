import { fetch } from 'expo/fetch';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { BackHandler } from 'react-native';

import { chooseGoogleAccount, googleSignInAvailable } from '@/features/auth/googleSignIn';
import { resolveReturnTarget, type AllowedReturnTarget } from '@/features/auth/returnTarget';
import { LoginScreen } from '@/features/auth/screens/LoginScreen';
import { SessionConfirmation } from '@/features/auth/screens/StartupStatus';
import { useStartupSession } from '@/features/auth/StartupSession';
import { requestPasswordReset, resetPassword, verifyPasswordResetCode, resendLoginOtp, submitGoogleLogin, submitLogin, submitRegistration, verifyLoginOtp } from '@/features/auth/submitLogin';
import { sessionToken } from '@/lib/storage/sessionToken';
import { theme } from '@/theme/tokens';

interface ConfirmedLogin {
  userId: string;
  fullName: string;
  destination: AllowedReturnTarget;
  requiresPasswordSetup?: true;
}

export default function LoginRoute() {
  const router = useRouter();
  const params=useLocalSearchParams();
  const destination=resolveReturnTarget(params.returnTo==='account'?'/account':params.returnTo);
  const initialMode=params.mode==='register'?'register':'login';
  const { startAuthenticatedSession, guestNotice } = useStartupSession();
  const [confirmedLogin, setConfirmedLogin] = useState<ConfirmedLogin>();
  const [rememberLogin, setRememberLogin] = useState(false);
  const continueAfterLogin = useEffectEvent(({ destination, ...account }: ConfirmedLogin) => {
    startAuthenticatedSession(account);
    router.replace(destination);
  });

  useEffect(() => {
    if (!confirmedLogin) return;
    const timer = setTimeout(() => continueAfterLogin(confirmedLogin), theme.startup.confirmationDuration);
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => {
      clearTimeout(timer);
      back.remove();
    };
  }, [confirmedLogin]);

  if (confirmedLogin) {
    return <SessionConfirmation title={`Chào ${confirmedLogin.fullName}`} message="Đăng nhập thành công" />;
  }

  const auth = {
    request: fetch,
    apiOrigin: process.env.EXPO_PUBLIC_API_URL,
    allowHttp: __DEV__,
    saveToken: rememberLogin ? sessionToken.saveToken : sessionToken.saveTemporaryToken,
  };

  return (
    <LoginScreen
      key={`${initialMode}:${destination}`}
      initialMode={initialMode}
      rememberLogin={{ checked: rememberLogin, onChange: setRememberLogin }}
      notice={guestNotice==='password-changed'?'Mật khẩu đã đổi. Vui lòng đăng nhập lại.':undefined}
      onBack={() => router.canGoBack() ? router.back() : router.replace('/')}
      onSubmit={(credentials, signal) => submitLogin(credentials, { ...auth, signal })}
      onGoogle={googleSignInAvailable ? async (signal, currentPassword) => {
        const credential = await chooseGoogleAccount(signal);
        if (!credential) return { kind: 'cancelled' };
        return currentPassword
          ? submitGoogleLogin(credential, { ...auth, signal }, currentPassword)
          : submitGoogleLogin(credential, { ...auth, signal });
      } : undefined}
      onRegister={(credentials, signal) => submitRegistration(credentials, { ...auth, signal, saveToken: sessionToken.saveToken })}
      onAuthenticated={({ userId, fullName, requiresPasswordSetup }) => setConfirmedLogin({ userId, fullName, destination,
        ...(requiresPasswordSetup ? { requiresPasswordSetup } : {}) })}
      onRequestPasswordReset={(email, signal) => requestPasswordReset(email, {
        request: fetch, apiOrigin: auth.apiOrigin, allowHttp: auth.allowHttp, signal,
      })}
      recoveryActions={{
        verify:(code,signal)=>verifyPasswordResetCode(code,{request:fetch,apiOrigin:auth.apiOrigin,allowHttp:auth.allowHttp,signal}),
        reset:(values,signal)=>resetPassword(values,{request:fetch,apiOrigin:auth.apiOrigin,allowHttp:auth.allowHttp,signal}),
      }}
      otp={{
        verify: (challengeId, code, signal) => verifyLoginOtp(challengeId, code, { ...auth, signal }),
        resend: (challengeId, signal) => resendLoginOtp(challengeId, { ...auth, signal }),
      }}
    />
  );
}
