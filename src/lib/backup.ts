import { Alert } from "react-native";
import { syncBacklogToSupabase } from "./sync";

/** Keep the existing call site while making the action a safe two-way sync. */
export function confirmRestoreFromCloud(
  userId: string,
  onComplete: () => void,
): void {
  Alert.alert(
    "Sync with Cloud",
    "Your local and cloud libraries will be merged. Local games will not be removed.",
    [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sync",
        onPress: async () => {
          const success = await syncBacklogToSupabase(userId);
          Alert.alert(
            success ? "Sync complete" : "Sync failed",
            success
              ? "Your local and cloud libraries are up to date."
              : "Could not sync right now. Your local games are still saved; try again when connected.",
            [{ text: "OK", onPress: onComplete }],
          );
        },
      },
    ],
  );
}
