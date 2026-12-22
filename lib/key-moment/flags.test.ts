import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_EVENT_FLAG, parseEventFlag } from "./flags.ts";

describe("event flags", () => {
  it("defaults to key_moment so old clients keep working", () => {
    assert.equal(parseEventFlag(undefined), DEFAULT_EVENT_FLAG);
    assert.equal(parseEventFlag(null), "key_moment");
    assert.equal(parseEventFlag(""), "key_moment");
  });

  it("accepts known flags only", () => {
    assert.equal(parseEventFlag("wish_wall"), "wish_wall");
    assert.equal(parseEventFlag("wish_burst"), "wish_burst");
    assert.equal(parseEventFlag("key_moment"), "key_moment");
    assert.equal(parseEventFlag("signatures"), null);
    assert.equal(parseEventFlag(1), null);
  });
});
