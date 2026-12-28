import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { supabase } from "../../src/lib/supabase";
import { authRedirectUrl } from "../../src/lib/authRedirect";
import {
  RESET_CODE_MAX_LENGTH,
  friendlyResetError,
  isCompleteResetCode,
  normalizeResetCode,
  resolveResetMode,
  validateNewPassword,
} from "../../src/lib/passwordReset";
import { colors, radius, spacing } from "../../src/constants/theme";
import { fontFamily } from "../../src/constants/typography";
import { useI18n } from "../../src/i18n";

export default function ResetPasswordScreen() {
  const { t } = useI18n();
  const params = useLocalSearchParams<{ email?: string | string[] }>();
  const emailParam = Array.isArray(params.email) ? params.email[0] : params.email;
  const email = emailParam?.trim() ?? "";

  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [didResend, setDidResend] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (isMounted) setHasSession(Boolean(session));
      },
    );
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (isMounted) setHasSession(Boolean(data.session));
      })
      .catch(() => {
        if (isMounted) setHasSession(false);
      });
    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const mode = resolveResetMode({ hasSession: hasSession ?? false, email });

  async function handleSubmit() {
    if (loading) return;

    if (mode === "code" && !isCompleteResetCode(code)) {
      setError(t("Enter the code from the email."));
      return;
    }

    const validationError = validateNewPassword(password, confirmPassword);
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      if (mode === "code") {
        const { error: verifyError } = await supabase.auth.verifyOtp({
          email,
          token: code,
          type: "recovery",
        });
        if (verifyError) {
          setError(friendlyResetError(verifyError.message));
          return;
        }
        // The code is spent and the session now exists: if updating the
        // password fails next, the screen must stop asking for a code it can
        // no longer verify.
        setHasSession(true);
      }

      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }

      router.replace("/(tabs)");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendCode() {
    if (!email) return;
    setLoading(true);
    setError(null);
    const { error: resendError } = await supabase.auth.resetPasswordForEmail(
      email,
      { redirectTo: authRedirectUrl("/auth/reset-password") },
    );
    setLoading(false);
    if (resendError) {
      setError(resendError.message);
      return;
    }
    setDidResend(true);
  }

  if (hasSession === null) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.foreground} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={styles.content}>
        <Text style={styles.title}>{t("Reset your password")}</Text>

        {mode === "missing-email" ? (
          <>
            <Text style={styles.subtitle}>
              {t("Go back to the sign-in screen and request a new code.")}
            </Text>
            <TouchableOpacity
              style={styles.button}
              onPress={() => router.replace("/auth/login")}
            >
              <Text style={styles.buttonText}>{t("Back to sign in")}</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.subtitle}>
              {mode === "code"
                ? t(
                    didResend
                      ? "We sent a new code to {{email}}."
                      : "We sent a code to {{email}}.",
                    { email },
                  )
                : t("Use at least 8 characters. Your other account data will not change.")}
            </Text>
            {error && <Text style={styles.error}>{t(error)}</Text>}
            {mode === "code" && (
              <TextInput
                style={[styles.input, styles.codeInput]}
                value={code}
                onChangeText={(value) => setCode(normalizeResetCode(value))}
                placeholder={t("Code from the email")}
                placeholderTextColor={colors.foregroundMuted}
                keyboardType="number-pad"
                // normalizeResetCode enforces the length. A native maxLength
                // equal to the code length would truncate a pasted "123-456"
                // before the normalizer sees it.
                maxLength={RESET_CODE_MAX_LENGTH + 6}
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                autoFocus
              />
            )}
            <View style={styles.passwordContainer}>
              <TextInput
                style={styles.passwordInput}
                value={password}
                onChangeText={setPassword}
                placeholder={t("New password")}
                placeholderTextColor={colors.foregroundMuted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                textContentType="newPassword"
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowPassword((v) => !v)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color={colors.foregroundMuted}
                />
              </TouchableOpacity>
            </View>
            <View style={styles.passwordContainer}>
              <TextInput
                style={styles.passwordInput}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder={t("Confirm new password")}
                placeholderTextColor={colors.foregroundMuted}
                secureTextEntry={!showConfirm}
                autoCapitalize="none"
                onSubmitEditing={handleSubmit}
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowConfirm((v) => !v)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name={showConfirm ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color={colors.foregroundMuted}
                />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[
                styles.button,
                (loading || (mode === "code" && !isCompleteResetCode(code))) &&
                  styles.disabled,
              ]}
              disabled={loading || (mode === "code" && !isCompleteResetCode(code))}
              onPress={handleSubmit}
            >
              {loading ? (
                <ActivityIndicator color={colors.foreground} />
              ) : (
                <Text style={styles.buttonText}>{t("Set new password")}</Text>
              )}
            </TouchableOpacity>
            {mode === "code" && (
              <TouchableOpacity disabled={loading} onPress={handleResendCode}>
                <Text style={styles.linkText}>{t("Resend code")}</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: {
    alignItems: "center",
    backgroundColor: colors.background,
    flex: 1,
    justifyContent: "center",
  },
  content: { flex: 1, justifyContent: "center", padding: spacing.lg, gap: spacing.md },
  title: { color: colors.foreground, fontSize: 28, fontFamily: fontFamily.displayBold },
  subtitle: { color: colors.foregroundMuted, fontSize: 15, marginBottom: spacing.sm },
  input: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.foreground,
    fontSize: 15,
    padding: spacing.md,
  },
  codeInput: { fontSize: 20, letterSpacing: 4, textAlign: "center" },
  passwordContainer: {
    alignItems: "center",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
  },
  passwordInput: {
    color: colors.foreground,
    flex: 1,
    fontSize: 15,
    padding: spacing.md,
  },
  eyeBtn: { paddingHorizontal: spacing.md },
  button: { backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  buttonText: { color: colors.foreground, fontFamily: fontFamily.sansSemibold, fontSize: 16 },
  disabled: { opacity: 0.6 },
  error: { color: colors.danger, textAlign: "center" },
  linkText: {
    color: colors.primary,
    fontFamily: fontFamily.sansSemibold,
    fontSize: 14,
    textAlign: "center",
  },
});
