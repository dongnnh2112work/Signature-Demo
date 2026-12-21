import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { EventFlag } from "@/lib/key-moment/flags";

const dir = process.env.VERCEL ? "/tmp" : path.join(process.cwd(), ".data");

// key_moment keeps its original file name so an existing local state survives.
function fileFor(flag: EventFlag) {
  return path.join(dir, flag === "key_moment" ? "key-moment.json" : `${flag}.json`);
}

const memory = new Map<EventFlag, boolean>();

function readActive(flag: EventFlag) {
  const cached = memory.get(flag);
  if (cached !== undefined) {
    return cached;
  }
  let value = false;
  try {
    const parsed = JSON.parse(readFileSync(fileFor(flag), "utf8")) as { active?: unknown };
    value = Boolean(parsed.active);
  } catch {
    value = false;
  }
  memory.set(flag, value);
  return value;
}

export function getLocalKeyMoment(flag: EventFlag = "key_moment") {
  return readActive(flag);
}

export function setLocalKeyMoment(active: boolean, flag: EventFlag = "key_moment") {
  memory.set(flag, active);
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(fileFor(flag), JSON.stringify({ active }), "utf8");
  } catch {
    // Memory still serves this process if the disk is not writable.
  }
  return active;
}
