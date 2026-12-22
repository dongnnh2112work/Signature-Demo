import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ENERGY_FULL_WISHES, LED_MAX_VISIBLE, absorbedCount, energyLevel, releaseStep } from "./energy.ts";

describe("star energy", () => {
  it("absorbs nothing until the 21st wish", () => {
    assert.equal(LED_MAX_VISIBLE, 20);
    assert.equal(absorbedCount(20), 0);
    assert.equal(absorbedCount(21), 1);
  });

  it("fills from outline to full and stays full", () => {
    assert.equal(energyLevel(0), 0);
    assert.ok(energyLevel(1) > 0);
    assert.equal(energyLevel(ENERGY_FULL_WISHES), 1);
    assert.equal(energyLevel(ENERGY_FULL_WISHES * 5), 1);
  });

  it("brings waiting wishes up one by one, faster when many wait", () => {
    assert.equal(releaseStep(0), 0);
    assert.equal(releaseStep(1), 1);
    assert.ok(releaseStep(30) > releaseStep(5));
    for (let n = 1; n < 500; n += 1) assert.ok(releaseStep(n) >= 1 && releaseStep(n) <= Math.min(n, 10));
  });
});
