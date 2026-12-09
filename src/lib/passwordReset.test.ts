import { test } from "node:test";
import assert from "node:assert/strict";
import {
  friendlyResetError,
  isCompleteResetCode,
  normalizeResetCode,
  resolveResetMode,
  validateNewPassword,
} from "./passwordReset.ts";

test("normalizeResetCode keeps digits and drops separators", () => {
  assert.equal(normalizeResetCode("123-456"), "123456");
  assert.equal(normalizeResetCode("123 456"), "123456");
  assert.equal(normalizeResetCode(" 1 2 3 4 5 6 7 "), "1234567");
  assert.equal(normalizeResetCode("abc123def456"), "123456");
  assert.equal(normalizeResetCode("1234-5678"), "12345678");
  assert.equal(normalizeResetCode("123456789012345"), "1234567890");
});

test("isCompleteResetCode accepts the code lengths GoTrue can issue", () => {
  assert.equal(isCompleteResetCode("123456"), true);
  assert.equal(isCompleteResetCode("12345678"), true);
  assert.equal(isCompleteResetCode("1234 5678"), true);
  assert.equal(isCompleteResetCode("1234567890"), true);
  assert.equal(isCompleteResetCode("12345"), false);
  assert.equal(isCompleteResetCode(""), false);
});

test("validateNewPassword rejects short and mismatched passwords", () => {
  assert.equal(
    validateNewPassword("1234567", "1234567"),
    "Password must be at least 8 characters.",
  );
  assert.equal(
    validateNewPassword("12345678", "12345679"),
    "Passwords do not match.",
  );
  assert.equal(validateNewPassword("12345678", "12345678"), null);
});

test("resolveResetMode prefers the existing session", () => {
  assert.equal(resolveResetMode({ hasSession: true, email: undefined }), "session");
  assert.equal(resolveResetMode({ hasSession: false, email: "a@b.co" }), "code");
  assert.equal(resolveResetMode({ hasSession: false, email: "  " }), "missing-email");
  assert.equal(resolveResetMode({ hasSession: false, email: null }), "missing-email");
});

test("friendlyResetError explains expired and used codes", () => {
  assert.equal(
    friendlyResetError("Token has expired or is invalid"),
    "That code is invalid or has expired. Request a new one.",
  );
  assert.equal(friendlyResetError("Some other failure"), "Some other failure");
});
