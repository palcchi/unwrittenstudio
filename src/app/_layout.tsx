import 'expo-sqlite/localStorage/install';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProjectProvider } from '../features/projects/ProjectStore';
import { useFonts } from 'expo-font';
import Inter_400Regular from '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf';
import Inter_500Medium from '@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf';
import Inter_600SemiBold from '@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf';
import Inter_700Bold from '@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf';
import Inter_800ExtraBold from '@expo-google-fonts/inter/800ExtraBold/Inter_800ExtraBold.ttf';

export default function Layout() {
  const [loaded, error] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  if (!loaded && !error) return null;
  return <ProjectProvider><SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
    <StatusBar style="dark" /><Stack screenOptions={{ headerShown: false, animation: 'none' }} />
  </SafeAreaView></ProjectProvider>;
}
