import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MESSAGE_MAX_LENGTH, clampMessage, sanitizeMessage } from "./sanitize.ts";
import { SIGN_REPEAT_SENDS, signFormAfterSuccess } from "./sign-flow.ts";

describe("repeat sends on /sign", () => {
  it("does not lock the sender after a successful send", () => {
    assert.equal(SIGN_REPEAT_SENDS, true);
    const next = signFormAfterSuccess();
    assert.equal(next.alreadySigned, false);
    assert.equal(next.persistLock, false);
    assert.equal(next.status, "form");
    assert.equal(next.message, "");
  });

  it("keeps the 50-character wish limit", () => {
    assert.equal(MESSAGE_MAX_LENGTH, 50);
  });

  it("cuts wishes at 50, counting Vietnamese letters as one", () => {
    assert.equal(clampMessage("a".repeat(80)).length, 50);
    // "ệ" typed as e + two combining marks is still one letter.
    const decomposed = "Chu\u0301c mu\u031B\u0300ng".repeat(10);
    const cut = clampMessage(decomposed);
    assert.equal(cut.length, 50);
    assert.ok(cut.startsWith("Chúc mừng"));
    // Never half an emoji.
    const emoji = clampMessage("x".repeat(49) + "🎉");
    assert.equal(emoji, "x".repeat(49));
    assert.equal(sanitizeMessage("  " + "b".repeat(70) + "  ").length, 50);
  });
});
