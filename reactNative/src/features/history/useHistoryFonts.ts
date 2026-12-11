import { useFonts } from 'expo-font';

const historyFonts = {
  SourceSansRegular: require('../../../assets/fonts/source-sans-3/SourceSans3-Regular.ttf'),
  SourceSansSemiBold: require('../../../assets/fonts/source-sans-3/SourceSans3-Semibold.ttf'),
};

export function useHistoryFonts() {
  const [loaded] = useFonts(historyFonts);
  return loaded;
}
