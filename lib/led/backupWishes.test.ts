import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BACKUP_WISHES, backupRows } from "./backupWishes.ts";
import { LED_TARGET_WISHES } from "./energy.ts";

describe("backup wishes", () => {
  it("are unique and within the 50-character limit guests have", () => {
    assert.equal(new Set(BACKUP_WISHES).size, BACKUP_WISHES.length);
    for (const wish of BACKUP_WISHES) assert.ok([...wish].length <= 50, wish);
  });

  it("add only what is missing", () => {
    assert.equal(backupRows(90).length, LED_TARGET_WISHES - 90);
    assert.equal(backupRows(LED_TARGET_WISHES).length, 0);
    assert.equal(backupRows(400).length, 0);
    assert.equal(new Set(backupRows(0).map((r) => r.id)).size, LED_TARGET_WISHES);
  });
});
