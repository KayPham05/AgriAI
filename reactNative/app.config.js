module.exports = ({ config }) => {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  const androidPackage = process.env.ANDROID_PACKAGE?.trim();
  const bundleIdentifier = process.env.IOS_BUNDLE_IDENTIFIER?.trim();
  if (iosClientId && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(iosClientId)) {
    throw new Error('Invalid EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID');
  }

  return {
    ...config,
    name: apiUrl === 'https://staging.tomari.id.vn'
      ? 'AgriVision Staging'
      : config.name,
    android: androidPackage ? { ...config.android, package: androidPackage } : config.android,
    ios: bundleIdentifier ? { ...config.ios, bundleIdentifier } : config.ios,
    plugins: iosClientId ? [
      ...(config.plugins ?? []),
      ['@react-native-google-signin/google-signin', {
        iosUrlScheme: iosClientId.split('.').reverse().join('.'),
      }],
    ] : config.plugins,
  };
};
