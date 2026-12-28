import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius, spacing } from "../../constants/theme";
import { fontFamily } from "../../constants/typography";
import { PLATFORMS } from "../../constants/platforms";
import { YearlyRecap } from "../../db/queries/stats";
import { shareViewAsImage } from "../../utils/share";
import { useI18n } from "../../i18n";

type Props = {
  visible: boolean;
  recap: YearlyRecap | null;
  isPreview: boolean;
  onClose: () => void;
};

type RecapSlide = {
  kicker: string;
  title: string;
  value?: string;
  detail: string;
  coverUrl?: string | null;
  summary?: { label: string; value: string }[];
};

export function YearlyRecapModal({ visible, recap, isPreview, onClose }: Props) {
  const { t } = useI18n();
  const cardRef = useRef<View>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [isSharing, setIsSharing] = useState(false);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const slides = useMemo<RecapSlide[]>(() => {
    if (!recap) return [];
    const items: RecapSlide[] = [
      {
        kicker: isPreview ? t("LIVE PREVIEW · PLAYLOGGED") : t("PLAYLOGGED · YEAR IN GAMES"),
        title: isPreview ? t("Your year in games so far") : t("Your year in games"),
        value: String(recap.year),
        detail: isPreview
          ? t("This recap keeps growing through Dec 31.")
          : t("A look back at the games you tracked."),
      },
    ];

    if (recap.addedGames > 0) {
      items.push({
        kicker: t("YOUR {{year}} LIBRARY", { year: recap.year }),
        title: t("New games joined your library"),
        value: String(recap.addedGames),
        detail: t(recap.addedGames === 1 ? "game added" : "games added"),
      });
    }

    if (recap.completedGames > 0) {
      items.push({
        kicker: t("QUESTS COMPLETED"),
        title: t("You finished these games"),
        value: String(recap.completedGames),
        detail:
          recap.completedGames === 1
            ? t("game still marked completed from {{year}}", { year: recap.year })
            : t("games still marked completed from {{year}}", { year: recap.year }),
      });
    }

    if (recap.topPlatformId != null) {
      const platform = PLATFORMS.find((item) => item.id === recap.topPlatformId);
      if (platform) {
        items.push({
          kicker: t("YOUR GO-TO PLATFORM"),
          title: t("You logged the most games on"),
          value: platform.shortName,
          detail: platform.name,
        });
      }
    }

    if (recap.topGenre) {
      items.push({
        kicker: t("YOUR MOST PLAYED GENRE"),
        title: recap.topGenre.name,
        value: String(recap.topGenre.gameCount),
        detail: recap.topGenre.gameCount === 1
          ? t("game in this genre joined your library this year.")
          : t("games in this genre joined your library this year."),
      });
    }

    if (recap.mostPlayedGame) {
      items.push({
        kicker: t("MOST HOURS LOGGED"),
        title: recap.mostPlayedGame.title,
        value: `${Math.round(recap.mostPlayedGame.totalHours)}h`,
        detail: t("Total hours currently logged in your library."),
        coverUrl: recap.mostPlayedGame.coverUrl,
      });
    }

    const topPlatform = PLATFORMS.find(
      (platform) => platform.id === recap.topPlatformId,
    );
    items.push({
      kicker: isPreview ? t("LIVE SNAPSHOT") : t("YOUR YEAR AT A GLANCE"),
      title: t("The whole recap, in one card"),
      detail: isPreview
        ? t("This snapshot will keep updating through Dec 31.")
        : t("Your {{year}} in games.", { year: recap.year }),
      coverUrl: recap.mostPlayedGame?.coverUrl,
      summary: [
        { label: t("Games added"), value: String(recap.addedGames) },
        { label: t("Games completed"), value: String(recap.completedGames) },
        { label: t("Top platform"), value: topPlatform?.shortName ?? "—" },
        { label: t("Top genre"), value: recap.topGenre?.name ?? "—" },
        {
          label: t("Most hours logged"),
          value: recap.mostPlayedGame
            ? `${recap.mostPlayedGame.title} · ${Math.round(recap.mostPlayedGame.totalHours)}h`
            : "—",
        },
      ],
    });
    return items;
  }, [isPreview, recap, t]);

  useEffect(() => {
    if (visible) setSlideIndex(0);
  }, [visible]);

  if (!recap || slides.length === 0) return null;

  const maxCardHeight = Math.max(360, height - insets.top - insets.bottom - 230);
  const cardWidth = Math.min(width - spacing.xl * 2, (maxCardHeight * 9) / 16);
  const cardHeight = (cardWidth * 16) / 9;
  const currentSlide = slides[Math.min(slideIndex, slides.length - 1)];

  async function handleShare() {
    if (!cardRef.current || isSharing) return;
    setIsSharing(true);
    try {
      await shareViewAsImage(cardRef, {
        dialogTitle: t("Share your {{year}} year in games", { year: recap.year }),
      });
    } finally {
      setIsSharing(false);
    }
  }

  function goToSlide(nextIndex: number) {
    setSlideIndex(Math.max(0, Math.min(slides.length - 1, nextIndex)));
  }

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={[styles.overlay, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.md }]}>
        <View style={[styles.header, { width: cardWidth }]}>
          <View>
            <Text style={styles.headerKicker}>{t("YEAR IN GAMES")}</Text>
            <Text style={styles.headerTitle}>{t("{{year}} recap", { year: recap.year })}</Text>
          </View>
          <TouchableOpacity
            onPress={onClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={t("Close yearly recap")}
          >
            <Ionicons name="close" size={24} color={colors.foreground} />
          </TouchableOpacity>
        </View>

        <View style={[styles.progressRow, { width: cardWidth }]}>
          {slides.map((slide, index) => (
            <View
              key={`${slide.kicker}-${index}`}
              style={[
                styles.progressTrack,
                index <= slideIndex && styles.progressTrackActive,
              ]}
            />
          ))}
        </View>

        <View
          ref={cardRef}
          collapsable={false}
          style={[styles.slideCard, { width: cardWidth, height: cardHeight }]}
        >
          <View style={styles.cardGlow} />
          {currentSlide.coverUrl ? (
            <Image
              source={{ uri: currentSlide.coverUrl }}
              style={styles.cover}
              contentFit="cover"
            />
          ) : null}
          <View style={styles.slideContent}>
            <Text style={styles.slideKicker}>{currentSlide.kicker}</Text>
            <Text style={styles.slideTitle}>{currentSlide.title}</Text>
            {currentSlide.value ? (
              <Text style={styles.slideValue}>{currentSlide.value}</Text>
            ) : null}
            {currentSlide.summary ? (
              <>
                <View style={styles.summaryList}>
                  {currentSlide.summary.map((item) => (
                    <View key={item.label} style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>{item.label}</Text>
                      <Text style={styles.summaryValue} numberOfLines={2}>
                        {item.value}
                      </Text>
                    </View>
                  ))}
                </View>
                <Text style={styles.slideDetail}>{currentSlide.detail}</Text>
              </>
            ) : (
              <Text style={styles.slideDetail}>{currentSlide.detail}</Text>
            )}
          </View>
          <Text style={styles.brand}>PLAYLOGGED</Text>
        </View>

        <View style={[styles.controls, { width: cardWidth }]}>
          <TouchableOpacity
            style={[styles.navButton, slideIndex === 0 && styles.disabledButton]}
            onPress={() => goToSlide(slideIndex - 1)}
            disabled={slideIndex === 0}
            accessibilityRole="button"
            accessibilityLabel={t("Previous recap slide")}
          >
            <Ionicons name="chevron-back" size={20} color={colors.foreground} />
          </TouchableOpacity>
          <Text style={styles.slideCount}>
            {slideIndex + 1} / {slides.length}
          </Text>
          <TouchableOpacity
            style={[styles.navButton, slideIndex === slides.length - 1 && styles.disabledButton]}
            onPress={() => goToSlide(slideIndex + 1)}
            disabled={slideIndex === slides.length - 1}
            accessibilityRole="button"
            accessibilityLabel={t("Next recap slide")}
          >
            <Ionicons name="chevron-forward" size={20} color={colors.foreground} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.shareButton, { width: cardWidth }]}
          onPress={handleShare}
          disabled={isSharing}
          accessibilityRole="button"
        >
          {isSharing ? (
            <ActivityIndicator color={colors.foreground} />
          ) : (
            <Ionicons name="share-outline" size={19} color={colors.foreground} />
          )}
          <Text style={styles.shareButtonText}>
            {isSharing ? t("Preparing...") : t("Share this slide")}
          </Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerKicker: {
    color: colors.primary,
    fontSize: 10,
    letterSpacing: 1.4,
    fontFamily: fontFamily.sansBold,
  },
  headerTitle: {
    color: colors.foreground,
    fontSize: 20,
    fontFamily: fontFamily.displayBold,
  },
  progressRow: {
    flexDirection: "row",
    gap: 4,
  },
  progressTrack: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  progressTrackActive: {
    backgroundColor: colors.primary,
  },
  slideCard: {
    overflow: "hidden",
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primary + "88",
    backgroundColor: colors.cardElevated,
    padding: spacing.lg,
    justifyContent: "space-between",
  },
  cardGlow: {
    position: "absolute",
    top: -100,
    right: -100,
    width: 270,
    height: 270,
    borderRadius: 200,
    backgroundColor: colors.primary + "22",
  },
  cover: {
    position: "absolute",
    top: 0,
    right: 0,
    width: "100%",
    height: "48%",
    opacity: 0.3,
  },
  slideContent: {
    flex: 1,
    justifyContent: "center",
    zIndex: 1,
  },
  slideKicker: {
    color: colors.primary,
    fontSize: 11,
    letterSpacing: 1.2,
    fontFamily: fontFamily.sansBold,
    marginBottom: spacing.md,
  },
  slideTitle: {
    color: colors.foreground,
    fontSize: 27,
    lineHeight: 34,
    fontFamily: fontFamily.displayBold,
  },
  slideValue: {
    color: colors.foreground,
    fontSize: 66,
    lineHeight: 76,
    fontFamily: fontFamily.monoBold,
    marginTop: spacing.lg,
  },
  slideDetail: {
    color: colors.foregroundMuted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: spacing.sm,
  },
  summaryList: {
    width: "100%",
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  summaryRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.background + "AA",
  },
  summaryLabel: {
    flex: 1,
    color: colors.foregroundMuted,
    fontSize: 12,
  },
  summaryValue: {
    flex: 1,
    color: colors.foreground,
    fontSize: 13,
    textAlign: "right",
    fontFamily: fontFamily.sansBold,
  },
  brand: {
    color: colors.foregroundMuted,
    fontSize: 10,
    letterSpacing: 1.4,
    fontFamily: fontFamily.sansBold,
    zIndex: 1,
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navButton: {
    width: 42,
    height: 42,
    borderRadius: radius.full,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  disabledButton: {
    opacity: 0.35,
  },
  slideCount: {
    color: colors.foregroundMuted,
    fontFamily: fontFamily.mono,
  },
  shareButton: {
    minHeight: 50,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  shareButtonText: {
    color: colors.foreground,
    fontFamily: fontFamily.sansBold,
  },
});
