import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Linking from "expo-linking";
import { Platform } from "react-native";
import { buildAppRedirectUrl } from "./redirectUrl";

export function getAppScheme(): string {
  const configured = Constants.expoConfig?.scheme;
  const resolved = Array.isArray(configured) ? configured[0] : configured;
  return typeof resolved === "string" && resolved.length > 0
    ? resolved
    : "playlogged";
}

/**
 * Redirect target handed to Supabase Auth for links that must return to the
 * app. Web keeps its own origin because a custom scheme is not reachable from
 * a browser; Expo Go keeps `exp://` because the custom scheme is not registered
 * there. Native builds always use the bare scheme so the URL stays the same in
 * development and production.
 */
export function authRedirectUrl(path: string): string {
  const isExpoGo =
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

  if (Platform.OS === "web" || isExpoGo) {
    return Linking.createURL(path);
  }

  return buildAppRedirectUrl(getAppScheme(), path);
}
