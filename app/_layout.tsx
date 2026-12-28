import "react-native-get-random-values";
import { useEffect, useState } from "react";
import { Stack, useRouter } from "expo-router";
import { Alert, AppState, Linking, Text } from "react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { initializeDatabase, setActiveOwner } from "../src/db/schema";
import { colors } from "../src/constants/theme";
import { fontFamily } from "../src/constants/typography";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { isSupabaseConfigured, supabase } from "../src/lib/supabase";
import { useAuthStore } from "../src/store/auth.store";
import { useUIStore } from "../src/store/ui.store";
import { syncBacklogToSupabase } from "../src/lib/sync";
import { useAppFonts } from "../src/constants/useAppFonts";
import { useAppUpdateCheck } from "../src/hooks/useAppUpdateCheck";
import { UpdateModal } from "../src/components/UpdateModal";
import {
  createSessionFromAuthUrl,
  isPasswordRecoveryUrl,
} from "../src/lib/authDeepLink";
import { useI18n } from "../src/i18n";

// React Native has no global font setting (unlike CSS).
// This sets Inter as the default font for every <Text> in the app.
// Individual styles can still override with fontFamily.sansBold, displayBold, mono, etc.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Text as any).defaultProps = { style: { fontFamily: fontFamily.sans } };

const queryClient = new QueryClient();

export default function RootLayout() {
  const { t } = useI18n();
  const fontsLoaded = useAppFonts();
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const { setSession } = useAuthStore();
  const session = useAuthStore((state) => state.session);
  const { hasSeenOnboarding, _hasHydrated } = useUIStore();
  const bumpRestoreVersion = useUIStore((state) => state.bumpRestoreVersion);
  const router = useRouter();
  const update = useAppUpdateCheck();

  useEffect(() => {
    try {
      initializeDatabase();
      setDbReady(true);
    } catch (e) {
      if (__DEV__) console.error("DB init failed", e);
      setDbError(String(e));
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setActiveOwner(null);
      setSession(null);
      return;
    }

    let isMounted = true;

    async function restoreSession() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        if (isMounted) {
          setActiveOwner(null);
          setSession(null);
          bumpRestoreVersion();
        }
        return;
      }

      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (error || !user) {
        await supabase.auth.signOut({ scope: "local" }).catch(() => null);
        if (isMounted) {
          setActiveOwner(null);
          setSession(null);
          bumpRestoreVersion();
        }
        return;
      }

      if (isMounted) {
        // Only a session restored from this installation may claim legacy rows.
        // A different account signing in later always receives its own partition.
        setActiveOwner(user.id, { claimLegacy: true });
        void syncBacklogToSupabase(user.id);
        setSession(session);
        bumpRestoreVersion();
      }
    }

    restoreSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      // restoreSession owns INITIAL_SESSION: it validates the user and sets
      // the SQLite owner before marking auth as ready. Publishing this event
      // here first lets Home query the temporary legacy owner and flash empty.
      if (_event === "INITIAL_SESSION") return;

      if (_event === "SIGNED_OUT") {
        setActiveOwner(null);
        bumpRestoreVersion();
      } else if (_event === "SIGNED_IN" && session?.user?.id) {
        setActiveOwner(session.user.id, { claimLegacy: true });
        bumpRestoreVersion();
        void syncBacklogToSupabase(session.user.id);
      }
      setSession(session);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [bumpRestoreVersion, setSession]);

  // Retry queued local writes when the app resumes or while it remains open.
  // This also handles a connection that returns after an offline edit.
  useEffect(() => {
    const userId = session?.user.id;
    if (!isSupabaseConfigured || !userId) return;

    const syncIfActive = () => {
      if (AppState.currentState === "active") {
        void syncBacklogToSupabase(userId);
      }
    };
    const interval = setInterval(syncIfActive, 30_000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void syncBacklogToSupabase(userId);
    });

    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [session?.user.id]);

  useEffect(() => {
    async function handleUrl(url: string | null) {
      if (!url || !isPasswordRecoveryUrl(url)) return;
      try {
        const created = await createSessionFromAuthUrl(url);
        if (created) router.replace("/auth/reset-password");
      } catch (error) {
        Alert.alert(t("Invalid reset link"), String(error));
        router.replace("/auth/login");
      }
    }

    void Linking.getInitialURL().then(handleUrl);
    const subscription = Linking.addEventListener("url", ({ url }) => {
      void handleUrl(url);
    });
    return () => subscription.remove();
  }, [router]);

  useEffect(() => {
    if (dbReady && fontsLoaded && _hasHydrated && !hasSeenOnboarding) {
      router.replace("/onboarding");
    }
  }, [dbReady, fontsLoaded, _hasHydrated, hasSeenOnboarding]);

  if (dbError) {
    return (
      <SafeAreaProvider>
        <Text
          style={{
            backgroundColor: colors.background,
            color: colors.danger,
            flex: 1,
            padding: 24,
            paddingTop: 80,
          }}
        >
          {t("Your local library could not be opened. Your data was not deleted. Please restart the app. If this continues, contact support and include:")}
          {`\n\n${dbError}`}
        </Text>
      </SafeAreaProvider>
    );
  }

  if (!dbReady || !fontsLoaded || !_hasHydrated) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <UpdateModal
          shouldShowModal={update.shouldShowModal}
          storeUrl={update.storeUrl}
          isForceUpdate={update.isForceUpdate}
          dismissModal={update.dismissModal}
        />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.foreground,
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="auth/login" options={{ headerShown: false }} />
          <Stack.Screen name="auth/register" options={{ headerShown: false }} />
          <Stack.Screen name="auth/reset-password" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false, animation: "fade" }} />
          <Stack.Screen
            name="profile/[username]"
            options={{ headerShown: true, title: "Profile" }}
          />
          <Stack.Screen
            name="profile/edit-platforms"
            options={{ headerShown: true }}
          />
        </Stack>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
