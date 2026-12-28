import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { colors, radius, spacing } from "../../constants/theme";
import { fontFamily } from "../../constants/typography";
import { YearlyRecap } from "../../db/queries/stats";
import { useI18n } from "../../i18n";

type Props = {
  recap: YearlyRecap;
  isPreview: boolean;
  onPress: () => void;
};

export function YearlyRecapCard({ recap, isPreview, onPress }: Props) {
  const { t } = useI18n();
  const activity = recap.addedGames + recap.completedGames;
  if (activity === 0) return null;

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.82}
      accessibilityRole="button"
      accessibilityLabel={t("Open your {{year}} year in games recap", { year: recap.year })}
    >
      <View style={styles.iconWrap}>
        <Ionicons name="sparkles-outline" size={22} color={colors.primary} />
      </View>
      <View style={styles.copy}>
        <Text style={styles.kicker}>{t("YOUR YEAR IN GAMES")}</Text>
        <Text style={styles.title}>
          {isPreview
            ? t("Preview your {{year}} recap", { year: recap.year })
            : t("Your {{year}} recap is ready", { year: recap.year })}
        </Text>
        <Text style={styles.subtitle}>
          {isPreview
            ? t("Live preview · updates through Dec 31")
            : t("{{added}} added · {{completed}} completed", {
                added: recap.addedGames,
                completed: recap.completedGames,
              })}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.foregroundMuted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary + "66",
    backgroundColor: colors.cardElevated,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary + "22",
  },
  copy: { flex: 1 },
  kicker: {
    color: colors.primary,
    fontSize: 10,
    letterSpacing: 1,
    fontFamily: fontFamily.sansBold,
  },
  title: {
    color: colors.foreground,
    fontSize: 15,
    fontFamily: fontFamily.sansBold,
    marginTop: 2,
  },
  subtitle: {
    color: colors.foregroundMuted,
    fontSize: 11,
    marginTop: 2,
  },
});
