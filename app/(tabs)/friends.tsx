import { useState, useCallback, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useNavigation } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { colors, spacing, radius } from "../../src/constants/theme";
import { useAuthStore } from "../../src/store/auth.store";
import { useUIStore } from "../../src/store/ui.store";
import { supabase } from "../../src/lib/supabase";
import { fontFamily } from "../../src/constants/typography";
import AboutModal from "../../src/features/about/AboutModal";
import { Avatar } from "../../src/components/Avatar";
import { useI18n } from "../../src/i18n";

type Profile = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
};

type FriendRequest = {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: string;
  created_at: string;
  sender?: Profile;
  receiver?: Profile;
};

type Friend = {
  user_id: string;
  friend_id: string;
  created_at: string;
  profile?: Profile;
};

export default function FriendsScreen() {
  const { t } = useI18n();
  const { session } = useAuthStore();
  const navigation = useNavigation();
  const [showAbout, setShowAbout] = useState(false);
  const setPendingFriendRequests = useUIStore(
    (state) => state.setPendingFriendRequests,
  );
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Profile[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pendingRequests, setPendingRequests] = useState<FriendRequest[]>([]);
  const [sentRequests, setSentRequests] = useState<FriendRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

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
          accessibilityLabel={t("About friends")}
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

  // ✅ hooks siempre se llaman — el check de sesión va al final
  useFocusEffect(
    useCallback(() => {
      if (!session) {
        setPendingFriendRequests(0);
        return;
      }
      loadFriends();
      return () => {
        setSearch("");
        setSearchResults([]);
      };
    }, [session, setPendingFriendRequests]),
  );

  async function loadFriends() {
    setLoading(true);
    setLoadError(false);
    const userId = session!.user.id;

    try {
      // Amigos: 2 queries en total (friends + batch de perfiles) en vez de N+1.
      const { data: friendsData, error: friendsError } = await supabase
        .from("friends")
        .select("user_id, friend_id, created_at")
        .eq("user_id", userId);
      if (friendsError) throw friendsError;

      if (friendsData && friendsData.length > 0) {
        const friendIds = friendsData.map((f) => f.friend_id);
        const { data: profiles, error: profilesError } = await supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url")
          .in("id", friendIds);
        if (profilesError) throw profilesError;

        const profileMap = new Map(profiles?.map((p) => [p.id, p]));
        setFriends(
          friendsData.map((f) => ({
            ...f,
            profile: profileMap.get(f.friend_id) ?? undefined,
          })),
        );
      } else {
        setFriends([]);
      }

      // Solicitudes pendientes: 2 queries en total en vez de N+1.
      const { data: requestsData, error: requestsError } = await supabase
        .from("friend_requests")
        .select("id, sender_id, receiver_id, status, created_at")
        .eq("receiver_id", userId)
        .eq("status", "pending");
      if (requestsError) throw requestsError;

      if (requestsData && requestsData.length > 0) {
        const senderIds = requestsData.map((r) => r.sender_id);
        const { data: senderProfiles, error: senderProfilesError } = await supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url")
          .in("id", senderIds);
        if (senderProfilesError) throw senderProfilesError;

        const senderMap = new Map(senderProfiles?.map((p) => [p.id, p]));
        const enriched = requestsData.map((r) => ({
          ...r,
          sender: senderMap.get(r.sender_id) ?? undefined,
        }));
        setPendingRequests(enriched);
        setPendingFriendRequests(enriched.length);
      } else {
        setPendingRequests([]);
        setPendingFriendRequests(0);
      }

      // Solicitudes enviadas por mí
      const { data: sentData, error: sentError } = await supabase
        .from("friend_requests")
        .select("id, sender_id, receiver_id, status, created_at")
        .eq("sender_id", userId)
        .eq("status", "pending");
      if (sentError) throw sentError;

      if (sentData && sentData.length > 0) {
        const receiverIds = sentData.map((r) => r.receiver_id);
        const { data: receiverProfiles, error: receiverProfilesError } = await supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url")
          .in("id", receiverIds);
        if (receiverProfilesError) throw receiverProfilesError;
        const profileMap = new Map(receiverProfiles?.map((p) => [p.id, p]));
        setSentRequests(
          sentData.map((r) => ({
            ...r,
            receiver: profileMap.get(r.receiver_id),
          })),
        );
      } else {
        setSentRequests([]);
      }
    } catch (err) {
      if (__DEV__) console.error("loadFriends error:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }

  async function handleSearch() {
    if (search.trim().length < 2) return;
    setSearchResults([]);

    // Strip PostgREST filter-syntax characters to prevent query injection.
    const safe = search.trim().replace(/[(),."']/g, "");

    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url")
        .or(`username.ilike.%${safe}%,display_name.ilike.%${safe}%`)
        .neq("id", session!.user.id)
        .limit(10);
      if (error) throw error;

      setSearchResults(data ?? []);
    } catch (err) {
      if (__DEV__) console.error("Search error:", err);
      Alert.alert(t("Search failed"), t("Check your connection and try again."));
    }
  }

  async function sendRequest(receiverId: string) {
    const { data: createdRequest, error } = await supabase
      .from("friend_requests")
      .insert({
        sender_id: session!.user.id,
        receiver_id: receiverId,
      })
      .select("id, sender_id, receiver_id, status, created_at")
      .single();

    if (error) {
      if (error.code === "23505") {
        Alert.alert(t("Already sent"), t("You already sent a request to this user."));
      } else {
        Alert.alert(t("Error"), error.message);
      }
    } else {
      const profile = searchResults.find((p) => p.id === receiverId);
      setSentRequests((prev) => [
        ...prev,
        {
          ...createdRequest,
          receiver: profile,
        },
      ]);
    }
  }

  async function cancelRequest(requestId: string) {
    try {
      const { error } = await supabase
        .from("friend_requests")
        .delete()
        .eq("id", requestId);
      if (error) throw error;
      setSentRequests((prev) => prev.filter((r) => r.id !== requestId));
    } catch (err) {
      if (__DEV__) console.error("cancelRequest error:", err);
      Alert.alert(t("Error"), t("The friend request could not be cancelled."));
    }
  }

  async function acceptRequest(requestId: string) {
    try {
      const { error } = await supabase.rpc("accept_friend_request", {
        p_request_id: requestId,
      });

      if (error) {
        if (__DEV__) console.error("Accept request error:", error);
        Alert.alert(t("Error"), `${t("Failed to add friend:")} ${error.message}`);
        return;
      }

      setPendingRequests((prev) => {
        const next = prev.filter((r) => r.id !== requestId);
        setPendingFriendRequests(next.length);
        return next;
      });

      await loadFriends();
      Alert.alert(t("Success"), t("Friend added!"));
    } catch (err) {
      if (__DEV__) console.error("acceptRequest error:", err);
      Alert.alert(t("Error"), String(err));
    }
  }

  async function rejectRequest(requestId: string) {
    try {
      const { error } = await supabase
        .from("friend_requests")
        .delete()
        .eq("id", requestId);

      if (error) {
        if (__DEV__) console.error("Reject error:", error);
        Alert.alert(t("Error"), `${t("Failed to reject:")} ${error.message}`);
        return;
      }

      setPendingRequests((prev) => {
        const next = prev.filter((r) => r.id !== requestId);
        setPendingFriendRequests(next.length);
        return next;
      });

      await loadFriends();
    } catch (err) {
      if (__DEV__) console.error("rejectRequest error:", err);
      Alert.alert(t("Error"), String(err));
    }
  }

  async function removeFriend(friendId: string) {
    Alert.alert(t("Remove Friend"), t("Are you sure?"), [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Remove"),
        style: "destructive",
        onPress: async () => {
          try {
            const { error } = await supabase
              .from("friends")
              .delete()
              .eq("user_id", session!.user.id)
              .eq("friend_id", friendId);
            if (error) throw error;

            await loadFriends();
          } catch (err) {
            Alert.alert(t("Error"), String(err));
          }
        },
      },
    ]);
  }

  const isFriend = (profileId: string) =>
    friends.some((f) => f.friend_id === profileId);

  // ✅ check de sesión al final, después de todos los hooks
  if (!session) {
    return (
      <View style={styles.guestContainer}>
        <Ionicons
          name="people-outline"
          size={64}
          color={colors.foregroundMuted}
        />
        <Text style={styles.guestTitle}>{t("Connect with friends")}</Text>
        <Text style={styles.guestDesc}>
          {t("Create an account to add friends and see their backlogs.")}
        </Text>
        <TouchableOpacity
          style={styles.guestBtn}
          onPress={() => router.push("/auth/login")}
        >
          <Text style={styles.guestBtnText}>{t("Sign In")}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push("/auth/register")}>
          <Text style={styles.guestLink}>{t("Create Account")}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // return (
  //   <View style={styles.container}>
  //     {/* Search */}
  //     <View style={styles.searchRow}>
  //       <TextInput
  //         style={styles.searchInput}
  //         placeholder="Search by username..."
  //         placeholderTextColor={colors.foregroundMuted}
  //         value={search}
  //         onChangeText={setSearch}
  //         onSubmitEditing={handleSearch}
  //         returnKeyType="search"
  //         autoCapitalize="none"
  //       />
  //       <TouchableOpacity style={styles.searchBtn} onPress={handleSearch}>
  //         {searching ? (
  //           <ActivityIndicator size="small" color={colors.primary} />
  //         ) : (
  //           <Ionicons name="search" size={20} color={colors.primary} />
  //         )}
  //       </TouchableOpacity>
  //     </View>

  //     {/* Search results */}
  //     {searchResults.length > 0 && (
  //       <View style={styles.section}>
  //         <Text style={styles.sectionLabel}>Search Results</Text>
  //         {searchResults.map((profile) => (
  //           <View key={profile.id} style={styles.userRow}>
  //             <View style={styles.avatar}>
  //               <Ionicons name="person" size={20} color={colors.primary} />
  //             </View>
  //             <View style={styles.userInfo}>
  //               <Text style={styles.username}>{profile.username}</Text>
  //               {profile.display_name && (
  //                 <Text style={styles.displayName}>{profile.display_name}</Text>
  //               )}
  //             </View>
  //             {isFriend(profile.id) ? (
  //               <Text style={styles.alreadyFriend}>Friends</Text>
  //             ) : (
  //               <TouchableOpacity
  //                 style={styles.addBtn}
  //                 onPress={() => sendRequest(profile.id)}
  //               >
  //                 <Text style={styles.addBtnText}>Add</Text>
  //               </TouchableOpacity>
  //             )}
  //           </View>
  //         ))}
  //       </View>
  //     )}

  //     {loading ? (
  //       <ActivityIndicator
  //         color={colors.primary}
  //         style={{ marginTop: spacing.xl }}
  //       />
  //     ) : (
  //       <FlatList
  //         data={[]}
  //         renderItem={null}
  //         ListHeaderComponent={
  //           <>
  //             {/* Pending requests */}
  //             {pendingRequests.length > 0 && (
  //               <View style={styles.section}>
  //                 <Text style={styles.sectionLabel}>
  //                   Pending Requests ({pendingRequests.length})
  //                 </Text>
  //                 {pendingRequests.map((req) => (
  //                   <View key={req.id} style={styles.userRow}>
  //                     <View style={styles.avatar}>
  //                       <Ionicons
  //                         name="person"
  //                         size={20}
  //                         color={colors.primary}
  //                       />
  //                     </View>
  //                     <View style={styles.userInfo}>
  //                       <Text style={styles.username}>
  //                         {req.sender?.username ?? "Unknown"}
  //                       </Text>
  //                       <Text style={styles.displayName}>
  //                         wants to be your friend
  //                       </Text>
  //                     </View>
  //                     <View style={styles.requestActions}>
  //                       <TouchableOpacity
  //                         style={styles.acceptBtn}
  //                         onPress={() => acceptRequest(req.id, req.sender_id)}
  //                       >
  //                         <Ionicons name="checkmark" size={18} color={colors.primaryForeground} />
  //                       </TouchableOpacity>
  //                       <TouchableOpacity
  //                         style={styles.rejectBtn}
  //                         onPress={() => rejectRequest(req.id)}
  //                       >
  //                         <Ionicons
  //                           name="close"
  //                           size={18}
  //                           color={colors.foregroundMuted}
  //                         />
  //                       </TouchableOpacity>
  //                     </View>
  //                   </View>
  //                 ))}
  //               </View>
  //             )}

  //             {/* Friends list */}
  //             <View style={styles.section}>
  //               <Text style={styles.sectionLabel}>
  //                 Friends ({friends.length})
  //               </Text>
  //               {friends.length === 0 ? (
  //                 <Text style={styles.emptyText}>
  //                   No friends yet. Search for someone to add.
  //                 </Text>
  //               ) : (
  //                 friends.map((f) => (
  //                   <TouchableOpacity
  //                     key={`${f.user_id}-${f.friend_id}`}
  //                     style={styles.userRow}
  //                     onPress={() => {
  //                       if (!f.profile?.username) return;
  //                       router.navigate(`/profile/${f.profile.username}`);
  //                     }}
  //                     activeOpacity={0.7}
  //                   >
  //                     <View style={styles.avatar}>
  //                       <Ionicons
  //                         name="person"
  //                         size={20}
  //                         color={colors.primary}
  //                       />
  //                     </View>
  //                     <View style={styles.userInfo}>
  //                       <Text style={styles.username}>
  //                         {f.profile?.username ?? "Unknown"}
  //                       </Text>
  //                       {f.profile?.display_name && (
  //                         <Text style={styles.displayName}>
  //                           {f.profile.display_name}
  //                         </Text>
  //                       )}
  //                     </View>
  //                     {/* ✅ Botón remove friend */}
  //                     <TouchableOpacity
  //                       style={styles.removeBtn}
  //                       onPress={() => {
  //                         const friendId =
  //                           f.user_id === session.user.id
  //                             ? f.friend_id
  //                             : f.user_id;
  //                         removeFriend(friendId);
  //                       }}
  //                       hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
  //                     >
  //                       <Ionicons
  //                         name="person-remove-outline"
  //                         size={18}
  //                         color={colors.foregroundMuted}
  //                       />
  //                     </TouchableOpacity>
  //                   </TouchableOpacity>
  //                 ))
  //               )}
  //             </View>
  //           </>
  //         }
  //       />
  //     )}
  //   </View>
  // );

  return (
    <View style={styles.container}>
      {/* 🔍 SEARCH (MEJORADO) */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color={colors.foregroundMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder={t("Search friends...")}
          placeholderTextColor={colors.foregroundMuted}
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={handleSearch}
        />
      </View>

      {/* 🔍 RESULTS (MÁS LIMPIO) */}
      {searchResults.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t("Search Results")}</Text>
          {searchResults.map((profile, index) => (
            <View key={profile.id}>
              {index > 0 && <View style={styles.separator} />}
              <View style={styles.userRow}>
                <Avatar
                  avatarUrl={profile.avatar_url}
                  username={profile.username}
                  displayName={profile.display_name}
                  size={40}
                />
                <View style={styles.userInfo}>
                  <Text style={styles.username}>{profile.username}</Text>
                  {profile.display_name && (
                    <Text style={styles.displayName}>
                      {profile.display_name}
                    </Text>
                  )}
                </View>

                {isFriend(profile.id) ? (
                  <Text style={styles.friendTag}>{t("Friends")}</Text>
                ) : sentRequests.some((r) => r.receiver_id === profile.id) ? (
                  <Text style={styles.pendingTag}>{t("Pending")}</Text>
                ) : (
                  <TouchableOpacity
                    style={styles.addBtn}
                    onPress={() => sendRequest(profile.id)}
                  >
                    <Text style={styles.addBtnText}>{t("Add")}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}
        </View>
      )}

      {loading ? (
        <ActivityIndicator style={{ marginTop: spacing.xl }} />
      ) : loadError ? (
        <View style={styles.loadError}>
          <Ionicons
            name="cloud-offline-outline"
            size={40}
            color={colors.foregroundMuted}
          />
          <Text style={styles.loadErrorTitle}>{t("Couldn't load friends")}</Text>
          <Text style={styles.loadErrorText}>
            {t("Check your connection and try again.")}
          </Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => void loadFriends()}
            accessibilityRole="button"
            accessibilityLabel={t("Retry loading friends")}
          >
            <Text style={styles.retryBtnText}>{t("Try again")}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={[]}
          renderItem={null}
          ListHeaderComponent={
            <>
              {/* 📨 REQUESTS */}
              {pendingRequests.length > 0 && (
                <View style={styles.cardHighlight}>
                  <Text style={styles.sectionTitle}>
                    {t("Requests ({{count}})", { count: pendingRequests.length })}
                  </Text>

                  {pendingRequests.map((req, index) => (
                    <View key={req.id}>
                      {index > 0 && <View style={styles.separator} />}
                      <View style={styles.userRow}>
                        <Avatar
                          avatarUrl={req.sender?.avatar_url}
                          username={req.sender?.username}
                          displayName={req.sender?.display_name}
                          size={40}
                        />
                        <View style={styles.userInfo}>
                          <Text style={styles.username}>
                            {req.sender?.username}
                          </Text>
                          <Text style={styles.displayName}>
                          {t("wants to connect")}
                          </Text>
                        </View>

                        <View style={styles.actions}>
                          <TouchableOpacity
                            style={styles.acceptBtn}
                            onPress={() => acceptRequest(req.id)}
                            accessibilityRole="button"
                            accessibilityLabel={t("Accept friend request from {{username}}", { username: req.sender?.username ?? t("user") })}
                          >
                            <Ionicons name="checkmark" size={16} color="#fff" />
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.rejectBtn}
                            onPress={() => rejectRequest(req.id)}
                            accessibilityRole="button"
                            accessibilityLabel={t("Decline friend request from {{username}}", { username: req.sender?.username ?? t("user") })}
                          >
                            <Ionicons
                              name="close"
                              size={16}
                              color={colors.foregroundMuted}
                            />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* 📤 SENT REQUESTS */}
              {sentRequests.length > 0 && (
                <View style={styles.card}>
                  <Text style={styles.sectionTitle}>
                    {t("Sent ({{count}})", { count: sentRequests.length })}
                  </Text>

                  {sentRequests.map((req, index) => (
                    <View key={req.id}>
                      {index > 0 && <View style={styles.separator} />}
                      <View style={styles.userRow}>
                        <Avatar
                          avatarUrl={req.receiver?.avatar_url}
                          username={req.receiver?.username}
                          displayName={req.receiver?.display_name}
                          size={40}
                        />
                        <View style={styles.userInfo}>
                          <Text style={styles.username}>
                            {req.receiver?.username}
                          </Text>
                          <Text style={styles.displayName}>{t("Pending...")}</Text>
                        </View>

                        <TouchableOpacity
                          style={styles.rejectBtn}
                          onPress={() => cancelRequest(req.id)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons
                            name="close"
                            size={16}
                            color={colors.foregroundMuted}
                          />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* 👥 FRIENDS */}
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>
                  {t("Friends ({{count}})", { count: friends.length })}
                </Text>

                {friends.length === 0 ? (
                  <Text style={styles.emptyText}>
                    {t("No friends yet. Start adding people 👀")}
                  </Text>
                ) : (
                  friends.map((f, index) => (
                    <View key={`${f.user_id}-${f.friend_id}`}>
                      {index > 0 && <View style={styles.separator} />}
                      <TouchableOpacity
                        style={styles.userRow}
                        onPress={() => {
                          if (!f.profile?.username) return;
                          router.navigate(`/profile/${f.profile.username}`);
                        }}
                        activeOpacity={0.7}
                      >
                        <Avatar
                          avatarUrl={f.profile?.avatar_url}
                          username={f.profile?.username}
                          displayName={f.profile?.display_name}
                          size={40}
                        />
                        <View style={styles.userInfo}>
                          <Text style={styles.username}>
                            {f.profile?.username}
                          </Text>
                          {f.profile?.display_name && (
                            <Text style={styles.displayName}>
                              {f.profile.display_name}
                            </Text>
                          )}
                        </View>

                        <TouchableOpacity
                          style={styles.removeBtn}
                          onPress={() => {
                            const friendId =
                              f.user_id === session.user.id
                                ? f.friend_id
                                : f.user_id;
                            removeFriend(friendId);
                          }}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          accessibilityRole="button"
                          accessibilityLabel={t("Remove {{username}}", { username: f.profile?.username ?? t("friend") })}
                        >
                          <Ionicons
                            name="person-remove-outline"
                            size={18}
                            color={colors.foregroundMuted}
                          />
                        </TouchableOpacity>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            </>
          }
        />
      )}
      <AboutModal visible={showAbout} onClose={() => setShowAbout(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.md,
  },
  guestContainer: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
  guestTitle: {
    color: colors.foreground,
    fontSize: 22,
    fontFamily: fontFamily.displayBold,
    textAlign: "center",
  },
  guestDesc: {
    color: colors.foregroundMuted,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
  },
  guestBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    marginTop: spacing.sm,
  },
  guestBtnText: {
    color: colors.primaryForeground,
    fontFamily: fontFamily.sansSemibold,
    fontSize: 15,
  },
  guestLink: {
    color: colors.primary,
    fontSize: 14,
    marginTop: spacing.sm,
  },
  searchRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  searchInput: {
    flex: 1,
    backgroundColor: colors.card,
    color: colors.foreground,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchBtn: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    width: 44,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionLabel: {
    color: colors.foregroundMuted,
    fontSize: 11,
    fontFamily: fontFamily.sansSemibold,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginBottom: spacing.md,
  },
  // userRow: {
  //   flexDirection: "row",
  //   alignItems: "center",
  //   gap: spacing.md,
  //   paddingVertical: spacing.sm,
  //   borderBottomWidth: 1,
  //   borderBottomColor: colors.border,
  // },
  // avatar: {
  //   width: 40,
  //   height: 40,
  //   borderRadius: 20,
  //   backgroundColor: colors.primary + "22",
  //   justifyContent: "center",
  //   alignItems: "center",
  // },
  userInfo: {
    flex: 1,
  },
  username: {
    color: colors.foreground,
    fontSize: 15,
    fontFamily: fontFamily.sansSemibold,
  },
  displayName: {
    color: colors.foregroundMuted,
    fontSize: 12,
  },
  alreadyFriend: {
    color: colors.primary,
    fontSize: 13,
    fontFamily: fontFamily.sansMedium,
  },
  addBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  addBtnText: {
    color: colors.primaryForeground,
    fontSize: 13,
    fontFamily: fontFamily.sansSemibold,
  },
  removeBtn: {
    padding: spacing.xs,
  },
  requestActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  acceptBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  rejectBtn: {
    backgroundColor: colors.card,
    borderRadius: radius.sm,
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyText: {
    color: colors.foregroundMuted,
    fontSize: 14,
    textAlign: "center",
    marginTop: spacing.lg,
  },
  loadError: {
    alignItems: "center",
    paddingHorizontal: spacing.xl,
    paddingTop: spacing["3xl"],
    gap: spacing.sm,
  },
  loadErrorTitle: {
    color: colors.foreground,
    fontSize: 18,
    fontFamily: fontFamily.sansSemibold,
    textAlign: "center",
  },
  loadErrorText: {
    color: colors.foregroundMuted,
    fontSize: 14,
    textAlign: "center",
  },
  retryBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  retryBtnText: {
    color: colors.primaryForeground,
    fontFamily: fontFamily.sansSemibold,
  },

  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.cardElevated,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },

  cardHighlight: {
    backgroundColor: colors.cardElevated,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },

  sectionTitle: {
    fontSize: 14,
    color: colors.foreground,
    marginBottom: spacing.md,
    fontFamily: fontFamily.sansSemibold,
  },

  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },

  separator: {
    height: 1,
    backgroundColor: colors.border,
  },

  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary + "22",
  },

  friendTag: {
    color: colors.primary,
    fontSize: 13,
  },

  pendingTag: {
    color: colors.foregroundMuted,
    fontSize: 13,
  },

  actions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
});
