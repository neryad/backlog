import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { colors, radius, spacing } from "../../constants/theme";
import { fontFamily } from "../../constants/typography";
import { YearlyRecap } from "../../db/queries/stats";

type Props = {
  recap: YearlyRecap;
  isPreview: boolean;
  onPress: () => void;
};

export function YearlyRecapCard({ recap, isPreview, onPress }: Props) {
  const activity = recap.addedGames + recap.completedGames;
  if (activity === 0) return null;

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.82}
      accessibilityRole="button"
      accessibilityLabel={`Open your ${recap.year} year in games recap`}
    >
      <View style={styles.iconWrap}>
        <Ionicons name="sparkles-outline" size={22} color={colors.primary} />
      </View>
      <View style={styles.copy}>
        <Text style={styles.kicker}>YOUR YEAR IN GAMES</Text>
        <Text style={styles.title}>
          {isPreview
            ? `Preview your ${recap.year} recap`
            : `Your ${recap.year} recap is ready`}
        </Text>
        <Text style={styles.subtitle}>
          {isPreview
            ? "Live preview · updates through Dec 31"
            : `${recap.addedGames} added · ${recap.completedGames} completed`}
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
    gap: spacing.md,
    padding: spacing.md,
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary + "66",
    backgroundColor: colors.cardElevated,
  },
  iconWrap: {
    width: 42,
    height: 42,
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
    fontSize: 16,
    fontFamily: fontFamily.sansBold,
    marginTop: 2,
  },
  subtitle: {
    color: colors.foregroundMuted,
    fontSize: 12,
    marginTop: 2,
  },
});
