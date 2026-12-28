import { Alert } from "react-native";
import { syncBacklogToSupabase } from "./sync";

/** Keep the existing call site while making the action a safe two-way sync. */
export function confirmRestoreFromCloud(
  userId: string,
  onComplete: () => void,
  t: (key: string) => string,
): void {
  Alert.alert(
    t("Sync with Cloud"),
    t("Your local and cloud libraries will be merged. Local games will not be removed."),
    [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Sync"),
        onPress: async () => {
          const success = await syncBacklogToSupabase(userId);
          Alert.alert(
            success ? t("Sync complete") : t("Sync failed"),
            success
              ? t("Your local and cloud libraries are up to date.")
              : t("Could not sync right now. Your local games are still saved; try again when connected."),
            [{ text: t("OK"), onPress: onComplete }],
          );
        },
      },
    ],
  );
}
