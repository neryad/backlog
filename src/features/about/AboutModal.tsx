import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Linking,
  ScrollView,
  Platform,
  Alert,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import Constants from "expo-constants";
import { colors, spacing, radius } from "../../constants/theme";
import { Image as ExpoImage } from "expo-image";
import { useAuthStore } from "../../store/auth.store";
import { supabase } from "../../lib/supabase";
import { fontFamily } from "../../constants/typography";
import { Avatar } from "../../components/Avatar";
import { confirmRestoreFromCloud } from "../../lib/backup";
import { getGameEntries } from "../../db/queries/game";
import { deleteLocalOwnerData } from "../../db/schema";
import { Paths, File } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useUIStore } from "../../store/ui.store";
import { useI18n } from "../../i18n";

type UserProfile = {
  avatar_url: string | null;
  username: string | null;
};

const DONATION_LABELS = ["Ko-fi", "PayPal"];

const LINKS = [
  {
    label: "Twitter / X",
    handle: "@NeryadG",
    url: "https://x.com/NeryadG",
    icon: "logo-twitter" as const,
    color: colors.socialTwitter,
  },
  {
    label: "Instagram",
    handle: "@neryad_dev",
    url: "https://www.instagram.com/neryad_dev",
    icon: "logo-instagram" as const,
    color: colors.socialInstagram,
  },
  {
    label: "GitHub",
    handle: "neryad",
    url: "https://github.com/neryad",
    icon: "logo-github" as const,
    color: colors.foreground,
  },
  {
    label: "Ko-fi",
    handle: "Buy me a coffee",
    url: "https://ko-fi.com/neryad",
    icon: "cafe" as const,
    color: colors.socialKofi,
  },
  {
    label: "PayPal",
    handle: "Donate via PayPal",
    url: "https://paypal.me/neryad",
    icon: "card" as const,
    color: colors.socialPaypal,
  },
];

type Props = {
  visible: boolean;
  onClose: () => void;
};

export default function AboutModal({ visible, onClose }: Props) {
  const { session } = useAuthStore();
  const { t } = useI18n();
  const languagePreference = useUIStore((state) => state.languagePreference);
  const setLanguagePreference = useUIStore((state) => state.setLanguagePreference);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (visible && session?.user.id) {
      fetchProfile();
    }
  }, [visible, session?.user.id]);

  async function fetchProfile() {
    if (!session?.user.id) return;
    try {
      const { data } = await supabase
        .from("profiles")
        .select("avatar_url, username")
        .eq("id", session.user.id)
        .single();

      if (data) {
        setProfile(data);
      }
    } catch (e) {
      console.error("Error fetching profile:", e);
    }
  }

  const visibleLinks =
    Platform.OS === "ios"
      ? LINKS.filter((l) => !DONATION_LABELS.includes(l.label))
      : LINKS;

  function openLink(url: string) {
    Linking.openURL(url).catch(() => null);
  }

  async function handleLogout() {
    Alert.alert(t("Sign Out"), t("Are you sure?"), [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Sign Out"),
        style: "destructive",
        onPress: async () => {
          await supabase.auth.signOut();
          onClose();
        },
      },
    ]);
  }

  async function confirmDeleteAccount() {
    if (!session || deletingAccount) return;

    setDeletingAccount(true);
    try {
      const { error } = await supabase.functions.invoke("delete-account");

      if (error) {
        Alert.alert(t("Error"), error.message);
        return;
      }

      deleteLocalOwnerData(session.user.id);
      await supabase.auth.signOut({ scope: "local" });
      onClose();
      router.replace("/auth/login");

      Alert.alert(t("Account deleted"), t("Your account was removed."));
    } catch (e) {
      Alert.alert(t("Error"), String(e));
    } finally {
      setDeletingAccount(false);
    }
  }

  function handleDeleteAccount() {
    Alert.alert(t("Delete account"), t("This cannot be undone."), [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Delete"),
        style: "destructive",
        onPress: confirmDeleteAccount,
      },
    ]);
  }

  async function handleExportData() {
    let exportFile: File | null = null;
    try {
      const entries = getGameEntries();
      const exportData = {
        exportedAt: new Date().toISOString(),
        app: "Playlogged",
        version: Constants.expoConfig?.version ?? "1.0.0",
        user: session?.user
          ? {
              email: session.user.email,
              id: session.user.id,
            }
          : null,
        gameEntries: entries.map((e) => ({
          title: e.game?.title ?? "Unknown",
          igdbId: e.game?.igdbId,
          platformId: e.platformId,
          status: e.status,
          personalRating: e.personalRating,
          hoursPlayed: e.hoursPlayed,
          notes: e.notes,
          isPublic: e.isPublic,
          createdAt: e.createdAt,
          updatedAt: e.updatedAt,
        })),
      };

      const json = JSON.stringify(exportData, null, 2);
      exportFile = Paths.cache.createFile(
        `playlogged-export-${Date.now()}.json`,
        "application/json",
      );
      exportFile.write(json);

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(exportFile.uri, {
          mimeType: "application/json",
          dialogTitle: t("Export Playlogged Data"),
        });
      } else {
        Alert.alert(
          t("Sharing unavailable"),
          t("The export was not saved because this device cannot open a secure share sheet."),
        );
      }
    } catch (e) {
      Alert.alert(t("Export failed"), String(e));
    } finally {
      try {
        exportFile?.delete();
      } catch {
        // Cache cleanup is best-effort; the OS can also purge this directory.
      }
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.handle} />

          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={22} color={colors.foregroundMuted} />
          </TouchableOpacity>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* HEADER */}
            <View style={styles.header}>
              <ExpoImage
                source={require("../../../assets/icons/ios-dark.png")}
                style={styles.appIcon}
              />
              <Text style={styles.appName}>Playlogged</Text>
              <Text style={styles.version}>
                v{Constants.expoConfig?.version ?? "1.0.0"}
              </Text>
              <Text style={styles.description}>
                {t("Track your backlog. Play more, manage less.")}
              </Text>
            </View>

            {/* ACCOUNT */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>{t("Account")}</Text>

              {session ? (
                <>
                  <View style={styles.accountRow}>
                    <Avatar
                      avatarUrl={profile?.avatar_url}
                      username={profile?.username}
                      size={36}
                    />
                    <Text style={styles.email} numberOfLines={1}>
                      {session.user.email}
                    </Text>
                  </View>

                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={styles.primaryBtn}
                      onPress={() => {
                        onClose();
                        router.push("/profile/edit-platforms");
                      }}
                    >
                      <Text style={styles.primaryBtnText}>{t("Gaming IDs")}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      onPress={handleLogout}
                    >
                      <Text style={styles.secondaryBtnText}>{t("Sign Out")}</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={styles.dangerBtn}
                    onPress={handleDeleteAccount}
                  >
                    <Text style={styles.dangerText}>
                      {deletingAccount ? t("Deleting...") : t("Delete Account")}
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={styles.helper}>
                    {t("Create an account to sync and add friends")}
                  </Text>

                  <View style={styles.authActions}>
                    <TouchableOpacity
                      style={[styles.primaryBtn, styles.authAction]}
                      onPress={() => {
                        onClose();
                        router.push("/auth/login");
                      }}
                    >
                      <Text style={styles.primaryBtnText}>{t("Sign In")}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.secondaryBtn, styles.authAction]}
                      onPress={() => {
                        onClose();
                        router.push("/auth/register");
                      }}
                    >
                      <Text style={styles.secondaryBtnText}>{t("Create Account")}</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>{t("Language")}</Text>
              <Text style={styles.helper}>{t("Choose the language used in Playlogged.")}</Text>
              {([
                ["system", "Device language"],
                ["en", "English"],
                ["es", "Español"],
              ] as const).map(([value, label]) => {
                const selected = languagePreference === value;
                return (
                  <TouchableOpacity
                    key={value}
                    style={[
                      styles.languageOption,
                      selected && styles.languageOptionSelected,
                    ]}
                    onPress={() => setLanguagePreference(value)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={t(label)}
                  >
                    <Text
                      style={[
                        styles.languageOptionText,
                        selected && styles.languageOptionTextSelected,
                      ]}
                    >
                      {t(label)}
                    </Text>
                    {selected && (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={colors.primary}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* DATA */}
            {session && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>{t("Data")}</Text>

                <View style={{ gap: spacing.sm }}>
                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={() =>
                      confirmRestoreFromCloud(session.user.id, onClose, t)
                    }
                  >
                    <Text style={styles.primaryBtnText}>
                      {t("Sync with Cloud")}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    onPress={handleExportData}
                  >
                    <Text style={styles.secondaryBtnText}>
                      {t("Export My Data")}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* LINKS */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>{t("Links")}</Text>

              {visibleLinks.map((link) => (
                <TouchableOpacity
                  key={link.label}
                  style={styles.linkRow}
                  onPress={() => openLink(link.url)}
                >
                  <Ionicons name={link.icon} size={18} color={link.color} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.linkLabel}>{link.label}</Text>
                    <Text style={styles.linkHandle}>{t(link.handle)}</Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={colors.foregroundMuted}
                  />
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.footer}>{t("Made for gamers 🎮")}</Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    maxHeight: "90%",
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: colors.border,
    alignSelf: "center",
    marginBottom: spacing.md,
    borderRadius: 2,
  },
  closeBtn: {
    position: "absolute",
    right: spacing.lg,
    top: spacing.lg,
  },

  header: {
    alignItems: "center",
    marginBottom: spacing.lg,
  },
  appIcon: {
    width: 72,
    height: 72,
    borderRadius: 18,
    marginBottom: spacing.sm,
  },
  appName: {
    color: colors.foreground,
    fontSize: 22,
    fontFamily: fontFamily.displayBold,
  },
  version: {
    color: colors.foregroundMuted,
    fontSize: 12,
  },
  description: {
    color: colors.foregroundMuted,
    fontSize: 13,
    textAlign: "center",
    marginTop: spacing.xs,
  },

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },

  sectionTitle: {
    color: colors.foregroundMuted,
    fontSize: 11,
    textTransform: "uppercase",
    marginBottom: spacing.sm,
  },

  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },

  email: {
    color: colors.foreground,
    flex: 1,
  },

  actionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },

  authActions: {
    gap: spacing.md,
  },

  authAction: {
    flex: 0,
    width: "100%",
    minHeight: 44,
    justifyContent: "center",
  },

  primaryBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    padding: spacing.sm,
    borderRadius: radius.md,
    alignItems: "center",
  },
  primaryBtnText: {
    color: colors.foreground,
    fontFamily: fontFamily.sansSemibold,
  },

  secondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    borderRadius: radius.md,
    alignItems: "center",
  },
  secondaryBtnText: {
    color: colors.foreground,
  },

  dangerBtn: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.danger + "22",
    alignItems: "center",
  },
  dangerText: {
    color: colors.danger,
  },

  helper: {
    color: colors.foregroundMuted,
    marginBottom: spacing.sm,
  },
  languageOption: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    marginTop: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.cardElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  languageOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary + "18",
  },
  languageOptionText: {
    color: colors.foreground,
    fontFamily: fontFamily.sansMedium,
    fontSize: 14,
  },
  languageOptionTextSelected: {
    fontFamily: fontFamily.sansSemibold,
  },

  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },

  linkLabel: {
    color: colors.foreground,
  },
  linkHandle: {
    color: colors.foregroundMuted,
    fontSize: 12,
  },

  footer: {
    textAlign: "center",
    color: colors.foregroundMuted,
    marginTop: spacing.lg,
  },
});
