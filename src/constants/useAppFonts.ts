/**
 * Gaming Backlog — useAppFonts hook
 *
 * Carga las 3 familias necesarias (Inter + Space Grotesk + JetBrains Mono).
 *
 * Uso (en App.tsx o root layout):
 *
 *   import { useAppFonts } from "./theme/useAppFonts";
 *   import * as SplashScreen from "expo-splash-screen";
 *
 *   SplashScreen.preventAutoHideAsync();
 *
 *   export default function App() {
 *     const fontsLoaded = useAppFonts();
 *     useEffect(() => {
 *       if (fontsLoaded) SplashScreen.hideAsync();
 *     }, [fontsLoaded]);
 *
 *     if (!fontsLoaded) return null;
 *     return <RootNavigator />;
 *   }
 */

import { useFonts } from "expo-font";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { SpaceGrotesk_500Medium } from "@expo-google-fonts/space-grotesk/500Medium";
import { SpaceGrotesk_600SemiBold } from "@expo-google-fonts/space-grotesk/600SemiBold";
import { SpaceGrotesk_700Bold } from "@expo-google-fonts/space-grotesk/700Bold";
import { JetBrainsMono_400Regular } from "@expo-google-fonts/jetbrains-mono/400Regular";
import { JetBrainsMono_500Medium } from "@expo-google-fonts/jetbrains-mono/500Medium";
import { JetBrainsMono_700Bold } from "@expo-google-fonts/jetbrains-mono/700Bold";

export function useAppFonts() {
  const [loaded] = useFonts({
    // Inter — UI
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    // Space Grotesk — Display
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
    // JetBrains Mono — Data
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });

  return loaded;
}

export default useAppFonts;
