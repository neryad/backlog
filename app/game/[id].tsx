
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Switch,
  Keyboard,
} from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter, Stack } from "expo-router";
import { useGameDetail } from "../../src/features/game-detail/useGameDetail";
import { GameStatus } from "../../src/types/game";
import { colors, spacing, radius } from "../../src/constants/theme";
import { PLATFORMS } from "../../src/constants/platforms";
import {
  GameShareCard,
  type GameShareCardFormat,
} from "../../src/components/GameShareCard";
import { shareViewAsImage } from "../../src/utils/share";
import { fontFamily } from "../../src/constants/typography";
import { useDeviceSize } from "../../src/hooks/useDeviceSize";
import { useI18n } from "../../src/i18n";

const STATUSES: { value: GameStatus; label: string; color: string }[] = [
  { value: "backlog", label: "Backlog", color: colors.foregroundMuted },
  { value: "playing", label: "Playing", color: colors.primary },
  { value: "playing-social", label: "Social", color: colors.statusPlayingSocial },
  { value: "paused", label: "Paused", color: colors.statusOnHold },
  { value: "completed", label: "Completed", color: colors.success },
  { value: "dropped", label: "Dropped", color: colors.danger },
  { value: "wishlist", label: "Wishlist", color: colors.warning },
];

export default function GameDetailScreen() {
  const { t } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { isTablet } = useDeviceSize();
  const {
    entry,
    setStatus,
    setRating,
    setNotes,
    setHours,
    setIsPublic,
    remove,
  } = useGameDetail(id);

  const scrollRef = useRef<ScrollView>(null);
  const notesRef = useRef<TextInput>(null);
  const notesSectionRef = useRef<View>(null);
  const shareCardRef = useRef<View>(null);
  const notesSectionY = useRef(0);

  const [editingNotes, setEditingNotes] = useState(false);
  const [notesValue, setNotesValue] = useState("");
  const [hoursValue, setHoursValue] = useState("");
  const [isSharing, setIsSharing] = useState(false);
  const [savingHours, setSavingHours] = useState(false);
  const [shareFormat, setShareFormat] = useState<GameShareCardFormat>("square");

  const game = entry?.game;
  const platform = entry
    ? PLATFORMS.find((p) => p.id === entry.platformId)
    : undefined;

  // Sync UI with entry
  useEffect(() => {
    if (entry) {
      setNotesValue(entry.notes ?? "");
      setHoursValue(String(entry.hoursPlayed ?? 0));
    }
  }, [entry]);

  // Scroll to notes when keyboard opens while editing
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => {
      if (editingNotes) {
        scrollRef.current?.scrollTo({
          y: Math.max(0, notesSectionY.current - 20),
          animated: false,
        });
      }
    });
    return () => sub.remove();
  }, [editingNotes]);

  function handleFocusNotes() {
    setEditingNotes(true);
    requestAnimationFrame(() => {
      notesRef.current?.focus();
    });
  }

  if (!entry) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  function handleDelete() {
    Alert.alert(t("Remove Game"), t('Remove "{{title}}"?', { title: game?.title ?? "" }), [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Remove"),
        style: "destructive",
        onPress: () => {
          remove();
          router.back();
        },
      },
    ]);
  }

  function handleSaveNotes() {
    setNotes(notesValue);
    setEditingNotes(false);
  }

  async function handleSaveHours() {
    const parsed = parseFloat(hoursValue);

    if (isNaN(parsed) || parsed < 0 || parsed > 9999) {
      setHoursValue(String(entry?.hoursPlayed ?? 0));
      return;
    }

    setSavingHours(true);
    setHours(parsed);

    setTimeout(() => setSavingHours(false), 600);
  }

  async function handleShareCard() {
    if (!shareCardRef.current || isSharing) return;

    try {
      setIsSharing(true);
      await shareViewAsImage(shareCardRef, {
        dialogTitle: t("Share your game"),
      });
    } finally {
      setIsSharing(false);
    }
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <Stack.Screen options={{ title: game?.title ?? t("Game") }} />
      {/* HERO */}
      {isTablet ? (
        <View style={styles.heroTablet}>
          <View style={styles.heroCoverSection}>
            {game?.coverUrl ? (
              <Image source={{ uri: game.coverUrl }} style={styles.coverLarge} />
            ) : (
              <View style={styles.coverPlaceholderLarge} />
            )}
          </View>
          <View style={styles.heroInfoSection}>
            <Text style={styles.titleLarge}>{game?.title}</Text>
            {game?.releaseYear && (
              <Text style={styles.metaLarge}>{game.releaseYear}</Text>
            )}
            {platform && <Text style={styles.metaLarge}>{platform.name}</Text>}
          </View>
        </View>
      ) : (
        <View style={styles.hero}>
          {game?.coverUrl ? (
            <Image source={{ uri: game.coverUrl }} style={styles.cover} />
          ) : (
            <View style={styles.coverPlaceholder} />
          )}

          <View style={styles.heroInfo}>
            <Text style={styles.title}>{game?.title}</Text>
            {game?.releaseYear && (
              <Text style={styles.meta}>{game.releaseYear}</Text>
            )}
            {platform && <Text style={styles.meta}>{platform.name}</Text>}
          </View>
        </View>
      )}

      {/* SUMMARY */}
      {game?.summary && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>{t("About")}</Text>
          <Text style={styles.summary}>{game.summary}</Text>
        </View>
      )}

      {/* STATUS */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>{t("Status")}</Text>

        <View style={styles.chips}>
          {STATUSES.map((s) => {
            const active = entry.status === s.value;

            return (
              <TouchableOpacity
                key={s.value}
                activeOpacity={0.8}
                style={[
                  styles.chip,
                  active && {
                    borderColor: s.color,
                    backgroundColor: s.color + "22",
                  },
                ]}
                onPress={() => setStatus(s.value)}
              >
                <Text
                  style={[
                    styles.chipText,
                    active && { color: s.color },
                  ]}
                >
                  {t(s.label)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* RATING */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>{t("Your Rating")}</Text>

        <View style={styles.ratingRow}>
          {[1,2,3,4,5,6,7,8,9,10].map((n) => {
            const active = entry.personalRating === n;

            return (
              <TouchableOpacity
                key={n}
                activeOpacity={0.8}
                style={[
                  styles.ratingBtn,
                  active && styles.ratingBtnActive,
                ]}
                onPress={() =>
                  setRating(active ? null : n)
                }
              >
                <Text
                  style={[
                    styles.ratingText,
                    active && styles.ratingTextActive,
                  ]}
                >
                  {n}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* HOURS */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>{t("Hours Played")}</Text>

        <View style={styles.hoursRow}>
          <TextInput
            style={styles.hoursInput}
            value={hoursValue}
            onChangeText={setHoursValue}
            onBlur={handleSaveHours}
            keyboardType="decimal-pad"
          />
          <Text style={styles.hoursLabel}>{t("hrs")}</Text>

          {savingHours && (
            <ActivityIndicator size="small" color={colors.primary} />
          )}
        </View>
      </View>

      {/* NOTES */}
      <View
        ref={notesSectionRef}
        onLayout={(e) => {
          notesSectionY.current = e.nativeEvent.layout.y;
        }}
        style={styles.section}
      >
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionLabel}>{t("Notes")}</Text>

          {!editingNotes && (
            <TouchableOpacity
              onPress={() => {
                setEditingNotes(true);
                handleFocusNotes();
              }}
            >
              <Text style={styles.editBtn}>{t("Edit")}</Text>
            </TouchableOpacity>
          )}
        </View>

        {editingNotes ? (
          <>
            <TextInput
              ref={notesRef}
              style={styles.notesInput}
              value={notesValue}
              onChangeText={setNotesValue}
              multiline
              autoFocus
              placeholder={t("Add your thoughts...")}
              placeholderTextColor={colors.foregroundMuted}
            />

            <TouchableOpacity style={styles.saveBtn} onPress={handleSaveNotes}>
              <Text style={styles.saveBtnText}>{t("Save Notes")}</Text>
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            onPress={() => {
              setEditingNotes(true);
              handleFocusNotes();
            }}
          >
            <Text style={entry.notes ? styles.notes : styles.notesEmpty}>
              {entry.notes || t("Tap to add notes...")}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* VISIBILITY */}
      <View style={styles.section}>
        <View style={styles.visibilityRow}>
          <View style={styles.visibilityCopy}>
            <Text style={styles.sectionLabel}>{t("Public community review")}</Text>
            <Text style={styles.visibilityHint}>
              {entry.isPublic
                ? t("Your rating and notes are visible to everyone. You can make this private anytime.")
                : t("Private — only you can see this entry. Turn this on to share it with the community.")}
            </Text>
          </View>

          <Switch
            value={entry.isPublic}
            onValueChange={setIsPublic}
            accessibilityRole="switch"
            accessibilityLabel={t("Public community review")}
            accessibilityHint={t("Controls whether your rating and notes are visible to everyone")}
          />
        </View>
      </View>

      {/* SHARE */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>{t("Share")}</Text>

        <View style={styles.shareFormatRow}>
          {([
            { value: "square", label: "Square" },
            { value: "story", label: "Story 9:16" },
          ] as const).map((option) => {
            const selected = shareFormat === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.shareFormatChip,
                  selected && styles.shareFormatChipSelected,
                ]}
                onPress={() => setShareFormat(option.value)}
              >
                <Text
                  style={[
                    styles.shareFormatText,
                    selected && styles.shareFormatTextSelected,
                  ]}
                >
                  {t(option.label)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.sharePreview}>
          <View ref={shareCardRef} collapsable={false}>
            <GameShareCard
              entry={entry}
              platformName={platform?.name}
              format={shareFormat}
            />
          </View>
        </View>

        <TouchableOpacity
          style={[styles.primaryBtn, isSharing && styles.disabled]}
          disabled={isSharing}
          onPress={handleShareCard}
        >
          <Text style={styles.primaryBtnText}>
            {isSharing
              ? t("Generating...")
              : shareFormat === "story"
                ? t("Share Story")
                : t("Share Square Card")}
          </Text>
        </TouchableOpacity>
      </View>

      {/* DELETE */}
      <TouchableOpacity style={styles.dangerBtn} onPress={handleDelete}>
        <Text style={styles.dangerText}>{t("Remove from Backlog")}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xl * 2 },

  center: { flex: 1, justifyContent: "center", alignItems: "center" },

  hero: {
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md,
  },

  cover: {
    width: 100,
    height: 140,
    borderRadius: radius.md,
  },

  coverPlaceholder: {
    width: 100,
    height: 140,
    borderRadius: radius.md,
    backgroundColor: colors.cardElevated,
  },

  heroInfo: { flex: 1, justifyContent: "center" },

  heroTablet: {
    flexDirection: "row",
    padding: spacing.lg,
    gap: spacing.lg,
  },

  heroCoverSection: {
    flex: 0,
  },

  heroInfoSection: {
    flex: 1,
    justifyContent: "center",
  },

  coverLarge: {
    width: 180,
    height: 250,
    borderRadius: radius.lg,
  },

  coverPlaceholderLarge: {
    width: 180,
    height: 250,
    borderRadius: radius.lg,
    backgroundColor: colors.cardElevated,
  },

  titleLarge: {
    fontSize: 28,
    color: colors.foreground,
    fontFamily: fontFamily.displayBold,
  },

  metaLarge: {
    fontSize: 16,
    color: colors.foregroundMuted,
    marginTop: spacing.xs,
  },

  title: {
    fontSize: 20,
    color: colors.foreground,
    fontFamily: fontFamily.displayBold,
  },

  meta: { color: colors.foregroundMuted },

  section: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },

  sectionLabel: {
    fontSize: 11,
    textTransform: "uppercase",
    color: colors.foregroundMuted,
    marginBottom: spacing.sm,
  },

  summary: { color: colors.foreground },

  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },

  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },

  chipText: { color: colors.foregroundMuted },

  ratingRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },

  ratingBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.cardElevated,
  },

  ratingBtnActive: {
    backgroundColor: colors.primary,
  },

  ratingText: { color: colors.foregroundMuted },

  ratingTextActive: { color: colors.foreground },

  hoursRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },

  hoursInput: {
    width: 80,
    textAlign: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: spacing.sm,
    color: colors.foreground,
  },

  hoursLabel: { color: colors.foregroundMuted },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
  },

  notesInput: {
    minHeight: 100,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: spacing.sm,
    color: colors.foreground,
  },

  notes: { color: colors.foreground },
  notesEmpty: { color: colors.foregroundMuted, fontStyle: "italic" },

  editBtn: { color: colors.primary },

  saveBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    padding: spacing.sm,
    borderRadius: radius.md,
    alignItems: "center",
  },

  saveBtnText: { color: colors.foreground },

  visibilityRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: spacing.md,
  },

  visibilityCopy: { flex: 1 },

  visibilityHint: { color: colors.foregroundMuted },

  sharePreview: {
    marginBottom: spacing.sm,
  },

  shareFormatRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },

  shareFormatChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },

  shareFormatChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary + "22",
  },

  shareFormatText: { color: colors.foregroundMuted },
  shareFormatTextSelected: { color: colors.primary, fontWeight: "700" },

  primaryBtn: {
    backgroundColor: colors.primary,
    padding: spacing.md,
    borderRadius: radius.md,
    alignItems: "center",
  },

  primaryBtnText: { color: colors.foreground },

  dangerBtn: {
    margin: spacing.md,
    borderWidth: 1,
    borderColor: colors.danger,
    padding: spacing.md,
    borderRadius: radius.md,
    alignItems: "center",
  },

  dangerText: { color: colors.danger },

  disabled: { opacity: 0.6 },
});

