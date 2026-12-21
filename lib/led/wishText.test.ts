import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PILL_TIERS, countLines, ledWishText, nextTier, wishTier } from "./wishText.ts";

describe("LED wish text", () => {
  it("keeps the PSD title/sub look for short wishes", () => {
    assert.deepEqual(ledWishText("Sức khỏe dồi dào"), {
      mode: "pair",
      title: "Sức khỏe",
      subtitle: "DỒI DÀO",
    });
    assert.equal(ledWishText("Tết vui").mode, "pair");
  });

  it("keeps an explicit split (new line or dash)", () => {
    const a = ledWishText("Chúc mừng năm mới\nAn khang thịnh vượng, vạn sự như ý");
    assert.equal(a.mode, "pair");
    const b = ledWishText("Gia đình - Hạnh phúc viên mãn");
    assert.deepEqual(b, { mode: "pair", title: "Gia đình", subtitle: "HẠNH PHÚC VIÊN MÃN" });
  });

  it("never splits a sentence in half", () => {
    const msg = "Chúc năm mới mọi nhà khang an tấn lộc, chúc mừng bạn 1 năm thành công";
    assert.deepEqual(ledWishText(msg), { mode: "body", text: msg });
  });

  it("wraps words greedily", () => {
    assert.equal(countLines("aaa", 10, 1000, false), 1);
    assert.ok(countLines("chúc ".repeat(40), 20, 300, false) > 5);
  });

  it("gives longer wishes a bigger pill, never past the last tier", () => {
    const short = wishTier(ledWishText("Sức khỏe dồi dào"));
    const mid = wishTier(ledWishText("Chúc cả công ty một năm mới thật nhiều thành công và sức khỏe"));
    const long = wishTier(ledWishText("Chúc năm mới ".repeat(16).trim().slice(0, 200)));
    assert.equal(short, 1);
    assert.ok(mid >= short && long > mid, `${short} ${mid} ${long}`);
    assert.ok(long <= PILL_TIERS[PILL_TIERS.length - 1]);
    assert.equal(nextTier(1), PILL_TIERS[1]);
    assert.equal(nextTier(PILL_TIERS[PILL_TIERS.length - 1]), PILL_TIERS[PILL_TIERS.length - 1]);
  });
});
