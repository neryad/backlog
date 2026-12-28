// import React, { useState, useCallback } from "react";
// import {
//   View,
//   TextInput,
//   FlatList,
//   Text,
//   TouchableOpacity,
//   StyleSheet,
//   Modal,
//   ActivityIndicator,
//   ListRenderItem,
// } from "react-native";
// import { Image } from "expo-image";
// import { GameSearchResult } from "../../src/types/igdb.types";
// import { useDebounce } from "../../src/hooks/useDebounce";
// import { useGameSearch } from "../../src/features/search/useGameSearch";
// import { colors, radius, spacing } from "../../src/constants/theme";
// import AddGameSheet from "../../src/features/search/AddGameSheet";
// import { fontFamily } from "../../src/constants/typography";

// export default function DiscoverScreen() {
//   const [query, setQuery] = useState("");
//   const [selected, setSelected] = useState<GameSearchResult | null>(null);
//   const debouncedQuery = useDebounce(query, 400);
//   const { data, isFetching, error } = useGameSearch(debouncedQuery);

//   const handleAdded = useCallback(() => setSelected(null), []);

//   const renderItem: ListRenderItem<GameSearchResult> = useCallback(
//     ({ item }) => (
//       <TouchableOpacity
//         style={styles.resultCard}
//         onPress={() => setSelected(item)}
//         activeOpacity={0.7}
//       >
//         {item.coverUrl ? (
//           <Image
//             source={{ uri: item.coverUrl }}
//             style={styles.cover}
//             contentFit="cover"
//           />
//         ) : (
//           <View style={styles.coverPlaceholder} />
//         )}
//         <View style={styles.info}>
//           <Text style={styles.title} numberOfLines={2}>
//             {item.title}
//           </Text>
//           {item.releaseYear && (
//             <Text style={styles.year}>{item.releaseYear}</Text>
//           )}
//           {item.summary && (
//             <Text style={styles.summary} numberOfLines={2}>
//               {item.summary}
//             </Text>
//           )}
//         </View>
//       </TouchableOpacity>
//     ),
//     [],
//   );

//   return (
//     <View style={styles.container}>
//       {/* Search Bar */}
//       <View style={styles.searchBar}>
//         <TextInput
//           style={styles.input}
//           placeholder="Search games..."
//           placeholderTextColor={colors.foregroundMuted}
//           value={query}
//           onChangeText={setQuery}
//           autoCorrect={false}
//           autoCapitalize="none"
//           returnKeyType="search"
//         />
//         {isFetching && (
//           <ActivityIndicator color={colors.primary} style={styles.spinner} />
//         )}
//       </View>

//       {/* Error */}
//       {error && (
//         <View style={styles.errorContainer}>
//           <Text style={styles.errorEmoji}>⚠️</Text>
//           <Text style={styles.errorTitle}>Search unavailable</Text>
//           <Text style={styles.errorSub}>
//             Check your connection and try again
//           </Text>
//         </View>
//       )}

//       {/* Results */}
//       <FlatList
//         data={data ?? []}
//         keyExtractor={(item) => String(item.igdbId)}
//         renderItem={renderItem}
//         contentContainerStyle={styles.list}
//         keyboardShouldPersistTaps="handled"
//         ListEmptyComponent={
//           debouncedQuery.length > 2 && !isFetching ? (
//             <Text style={styles.empty}>No results for "{debouncedQuery}"</Text>
//           ) : null
//         }
//       />

//       {/* Add Game Modal */}
//       <Modal visible={!!selected} transparent animationType="slide">
//         <View style={styles.modalOverlay}>
//           {selected && (
//             <AddGameSheet
//               game={selected}
//               onAdded={handleAdded}
//               onCancel={() => setSelected(null)}
//             />
//           )}
//         </View>
//       </Modal>
//     </View>
//   );
// }

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: colors.background,
//   },
//   searchBar: {
//     flexDirection: "row",
//     alignItems: "center",
//     margin: spacing.md,
//     backgroundColor: colors.card,
//     borderRadius: radius.md,
//     borderWidth: 1,
//     borderColor: colors.border,
//     paddingHorizontal: spacing.md,
//   },
//   input: {
//     flex: 1,
//     color: colors.foreground,
//     fontSize: 15,
//     paddingVertical: spacing.md,
//   },
//   spinner: {
//     marginLeft: spacing.sm,
//   },
//   list: {
//     paddingBottom: spacing.xl,
//   },
//   resultCard: {
//     flexDirection: "row",
//     padding: spacing.sm,
//     marginHorizontal: spacing.md,
//     marginBottom: spacing.sm,
//     backgroundColor: colors.card,
//     borderRadius: radius.md,
//     borderWidth: 1,
//     borderColor: colors.border,
//     gap: spacing.sm,
//   },
//   cover: {
//     width: 60,
//     height: 80,
//     borderRadius: radius.sm,
//   },
//   coverPlaceholder: {
//     width: 60,
//     height: 80,
//     borderRadius: radius.sm,
//     backgroundColor: colors.cardElevated,
//   },
//   info: {
//     flex: 1,
//     justifyContent: "center",
//     gap: spacing.xs,
//   },
//   title: {
//     color: colors.foreground,
//     fontSize: 15,
//     fontFamily: fontFamily.sansSemibold,
//   },
//   year: {
//     color: colors.foregroundMuted,
//     fontSize: 12,
//   },
//   summary: {
//     color: colors.foregroundMuted,
//     fontSize: 12,
//     lineHeight: 17,
//   },
//   error: {
//     color: colors.danger,
//     textAlign: "center",
//     padding: spacing.md,
//   },
//   empty: {
//     color: colors.foregroundMuted,
//     textAlign: "center",
//     padding: spacing.xl,
//   },
//   modalOverlay: {
//     flex: 1,
//     backgroundColor: colors.overlay,
//     justifyContent: "flex-end",
//   },

//   errorContainer: {
//     alignItems: "center",
//     padding: spacing.xl,
//     gap: spacing.sm,
//   },
//   errorEmoji: {
//     fontSize: 32,
//   },
//   errorTitle: {
//     color: colors.foreground,
//     fontSize: 16,
//     fontFamily: fontFamily.sansSemibold,
//   },
//   errorSub: {
//     color: colors.foregroundMuted,
//     fontSize: 13,
//     textAlign: "center",
//   },
// });
import React, { useState, useCallback, useEffect } from "react";
import {
  View,
  TextInput,
  FlatList,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ActivityIndicator,
  ListRenderItem,
} from "react-native";
import { Image } from "expo-image";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useNavigation } from "expo-router";

import { GameSearchResult } from "../../src/types/igdb.types";
import { useDebounce } from "../../src/hooks/useDebounce";
import { useDeviceSize } from "../../src/hooks/useDeviceSize";
import { useGameSearch } from "../../src/features/search/useGameSearch";
import { colors, radius, spacing } from "../../src/constants/theme";
import AddGameSheet from "../../src/features/search/AddGameSheet";
import { fontFamily } from "../../src/constants/typography";
import AboutModal from "../../src/features/about/AboutModal";
import { useI18n } from "../../src/i18n";

export default function DiscoverScreen() {
  const { t } = useI18n();
  const navigation = useNavigation();
  const { isTablet } = useDeviceSize();
  const [showAbout, setShowAbout] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<GameSearchResult | null>(null);

  const debouncedQuery = useDebounce(query, 400);
  const { data, isFetching, error, refetch } = useGameSearch(debouncedQuery);

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={() => setShowAbout(true)}
          style={{
            marginRight: spacing.md,
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
          }}
          accessibilityRole="button"
          accessibilityLabel={t("About game discovery")}
        >
          <Ionicons
            name="information-circle-outline"
            size={24}
            color={colors.foregroundMuted}
          />
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  const handleAdded = useCallback(() => setSelected(null), []);

  const renderItem: ListRenderItem<GameSearchResult> = useCallback(
    ({ item }) => (
      <TouchableOpacity
        style={styles.card}
        onPress={() => setSelected(item)}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`Add ${item.title}${item.releaseYear ? `, released ${item.releaseYear}` : ""}`}
        accessibilityHint="Opens options for adding this game to your library"
      >
        {item.coverUrl ? (
          <Image
            source={{ uri: item.coverUrl }}
            style={styles.cover}
            contentFit="cover"
          />
        ) : (
          <View style={styles.coverPlaceholder} />
        )}

        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>

          {item.releaseYear && (
            <Text style={styles.meta}>{item.releaseYear}</Text>
          )}

          {item.summary && (
            <Text style={styles.summary} numberOfLines={2}>
              {item.summary}
            </Text>
          )}
        </View>

        <Ionicons
          name="add-circle-outline"
          size={22}
          color={colors.primary}
        />
      </TouchableOpacity>
    ),
    [],
  );

  const showEmptyState =
    debouncedQuery.length === 0 && !isFetching && !error;

  return (
    <View style={styles.container}>
      {/* SEARCH */}
      <View style={styles.searchContainer}>
        <Ionicons
          name="search"
          size={18}
          color={colors.foregroundMuted}
        />

        <TextInput
          style={styles.input}
          placeholder={t("Search games...")}
          placeholderTextColor={colors.foregroundMuted}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel={t("Search games")}
          accessibilityHint={t("Enter a game title to search the catalog")}
        />

        {isFetching && (
          <ActivityIndicator size="small" color={colors.primary} />
        )}
      </View>

      {/* EMPTY INITIAL */}
      {showEmptyState && (
        <View style={styles.emptyState}>
          <Ionicons
            name="game-controller-outline"
            size={48}
            color={colors.foregroundMuted}
          />
          <Text style={styles.emptyTitle}>{t("Discover games")}</Text>
          <Text style={styles.emptySub}>
            {t("Search any game and add it to your backlog")}
          </Text>
        </View>
      )}

      {/* ERROR */}
      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorEmoji}>⚠️</Text>
          <Text style={styles.errorTitle}>{t("Search unavailable")}</Text>
          <Text style={styles.errorSub}>
            {t("Check your connection and try again")}
          </Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => void refetch()}
            accessibilityRole="button"
            accessibilityLabel={t("Retry game search")}
          >
            <Text style={styles.retryButtonText}>{t("Try again")}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* RESULTS */}
      <FlatList
        data={data ?? []}
        keyExtractor={(item) => String(item.igdbId)}
        renderItem={renderItem}
        numColumns={isTablet ? 2 : 1}
        columnWrapperStyle={isTablet ? styles.listRow : undefined}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          debouncedQuery.length > 2 && !isFetching && !error ? (
            <Text style={styles.emptyResults}>
              {t('No results for "{{query}}"', { query: debouncedQuery })}
            </Text>
          ) : null
        }
      />

      {/* MODAL */}
      <Modal visible={!!selected} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          {selected && (
            <AddGameSheet
              game={selected}
              onAdded={handleAdded}
              onCancel={() => setSelected(null)}
            />
          )}
        </View>
      </Modal>
      <AboutModal visible={showAbout} onClose={() => setShowAbout(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  /* SEARCH */
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    margin: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },

  input: {
    flex: 1,
    color: colors.foreground,
    fontSize: 15,
  },

  /* LIST */
  list: {
    paddingBottom: spacing.xl,
  },

  listRow: {
    paddingHorizontal: spacing.md,
  },

  /* CARD */
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },

  cover: {
    width: 60,
    height: 80,
    borderRadius: radius.sm,
  },

  coverPlaceholder: {
    width: 60,
    height: 80,
    borderRadius: radius.sm,
    backgroundColor: colors.cardElevated,
  },

  info: {
    flex: 1,
    gap: spacing.xs,
  },

  title: {
    color: colors.foreground,
    fontSize: 15,
    fontFamily: fontFamily.sansSemibold,
  },

  meta: {
    color: colors.foregroundMuted,
    fontSize: 12,
  },

  summary: {
    color: colors.foregroundMuted,
    fontSize: 12,
    lineHeight: 16,
  },

  /* EMPTY STATE */
  emptyState: {
    alignItems: "center",
    marginTop: spacing.xl,
    gap: spacing.sm,
  },

  emptyTitle: {
    color: colors.foreground,
    fontSize: 16,
    fontFamily: fontFamily.sansSemibold,
  },

  emptySub: {
    color: colors.foregroundMuted,
    fontSize: 13,
    textAlign: "center",
  },

  emptyResults: {
    textAlign: "center",
    color: colors.foregroundMuted,
    marginTop: spacing.lg,
  },

  /* ERROR */
  errorContainer: {
    alignItems: "center",
    padding: spacing.xl,
    gap: spacing.sm,
  },

  errorEmoji: {
    fontSize: 32,
  },

  errorTitle: {
    color: colors.foreground,
    fontSize: 16,
    fontFamily: fontFamily.sansSemibold,
  },

  errorSub: {
    color: colors.foregroundMuted,
    fontSize: 13,
    textAlign: "center",
  },
  retryButton: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  retryButtonText: {
    color: colors.primaryForeground,
    fontFamily: fontFamily.sansSemibold,
  },

  /* MODAL */
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "flex-end",
  },
});
