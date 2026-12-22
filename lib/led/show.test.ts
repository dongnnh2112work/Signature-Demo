import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LED_STEPS, flagChanges, nextStep, stepFromFlags, type LedFlags } from "./show.ts";

const QR: LedFlags = { key_moment: false, wish_wall: false, wish_burst: false, wish_backup: false };

describe("LED show steps", () => {
  it("walks QR → charging → all wishes → reward, one switch at a time", () => {
    let flags = QR;
    const seen = [stepFromFlags(flags)];
    for (let to = nextStep("qr"); to; to = nextStep(to)) {
      const changes = flagChanges(flags, to);
      assert.equal(changes.length, 1);
      flags = { ...flags, ...Object.fromEntries(changes) };
      seen.push(stepFromFlags(flags));
    }
    assert.deepEqual(seen, [...LED_STEPS]);
  });

  it("reaches any step from any other", () => {
    for (let bits = 0; bits < 16; bits += 1) {
      const from: LedFlags = { key_moment: !!(bits & 1), wish_wall: !!(bits & 2), wish_burst: !!(bits & 4), wish_backup: !!(bits & 8) };
      for (const to of LED_STEPS) {
        const after = { ...from, ...Object.fromEntries(flagChanges(from, to)) };
        assert.equal(stepFromFlags(after), to);
      }
    }
  });

  it("turns Key Moment off last, so the reward covers the change behind it", () => {
    const changes = flagChanges({ key_moment: true, wish_wall: true, wish_burst: true, wish_backup: true }, "qr");
    assert.equal(changes.at(-1)?.[0], "key_moment");
  });
});
