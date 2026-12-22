"use client";

import { QRCodeSVG } from "qrcode.react";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from "react";
import { LedStarGlint } from "@/components/LedAmbient";
import { LedBackdrop } from "@/components/LedBackdrop";
import { LedEnergyStar } from "@/components/LedEnergyStar";
import { LedRewardFx } from "@/components/LedRewardFx";
import { LedChip, LedPill, WishAt, type WishMotion } from "@/components/LedWish";
import { event } from "@/lib/event";
import { subscribeKeyMoment } from "@/lib/key-moment/client";
import {
  createKmState,
  kmPhaseDelay,
  kmRewardVisible,
  reduceKm,
  type KmPhase,
} from "@/lib/key-moment/sequence";
import { backupRows } from "@/lib/led/backupWishes";
import {
  ABSORB_MS,
  BURST_OUT_MS,
  BURST_SPREAD_MS,
  CHARGE_MS,
  ENERGY_FULL_WISHES,
  FULL_HOLD_MS,
  LED_MAX_VISIBLE,
  LED_TARGET_WISHES,
  POP_AFTER_ABSORB_MS,
  POP_STAGGER_MS,
  RELEASE_MS,
  absorbedCount,
  energyLevel,
  releaseStep,
} from "@/lib/led/energy";
import { DEFAULT_REWARD, REWARD_STYLES, parseRewardStyle } from "@/lib/led/reward";
import { layoutScatter, type Scatter } from "@/lib/led/scatter";
import { EMPTY_SLOTS, layoutSlots, type SlotItem } from "@/lib/led/slots";
import {
  LIGHT_RECT,
  PILL_HEIGHT,
  PILL_WIDTH,
  QR_RECT,
  REWARD_RECT,
  SPOTLIGHT_MAX,
  SPOTLIGHT_MS,
  STAGE_BURST_MS,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  STAR_CENTER,
  STAR_QR_RECT,
  fitStage,
  starDistance,
} from "@/lib/led/stage";
import { chipSize, ledWishText, nextTier, wishTier } from "@/lib/led/wishText";
import { listSignatures, subscribeSignatures } from "@/lib/signatures/client";
import { mergeAdmitBatch } from "@/lib/signatures/entrance";
import type { Box, Rect } from "@/lib/signatures/layout";
import { reconcileSignatureSnapshot } from "@/lib/signatures/pages";
import type { SignatureRow } from "@/lib/supabase/types";

const LED_ART = [
  event.ledBackgroundSrc,
  event.ledLightSrc,
  event.ledStarSrc,
  event.ledStarOutlineSrc,
  event.ledStarQrSrc,
  event.ledPillLeftSrc,
  event.ledPillRightSrc,
  event.ledRewardBurstSrc,
];

/** Up to this many wishes, the unleashed wall uses the full pill art. */
const FULL_ART_MAX = 24;
const FULL_ART_SCALE = 0.95;
const FULL_CHIP_SCALE = 1.7;
/** Past this many, wishes stop bobbing one by one, to stay smooth. */
const FULL_FLOAT_MAX = 150;
/** After the first pills pop up, wait this long before the star starts to fill. */
const FIRST_RELEASE_WAIT_MS = 2600;

function rectStyle(rect: Rect): CSSProperties {
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

function rowTier(row: SignatureRow) {
  return row.message ? wishTier(ledWishText(row.message)) : 1;
}

type FullLayout = Scatter & { art: boolean };
type Absorbing = { row: SignatureRow; box: Box; tier: number; delay: number };

type Props = {
  /** Guest sign-in URL encoded in the QR inside the star. */
  signUrl: string;
  /** Which way the wishes turn into +100 S-REWARD (see lib/led/reward.ts). */
  reward?: string;
};

/**
 * The LED show, four frames switched from /admin:
 * QR → wishes charge the star → the star unleashes every wish → +100 S-REWARD.
 */
export function SignatureWall({ signUrl, reward }: Props) {
  const rewardStyle = reward ? parseRewardStyle(reward) : DEFAULT_REWARD;
  const flyMs = REWARD_STYLES[rewardStyle].flyMs;
  const mainRef = useRef<HTMLElement>(null);
  // Start at 0 on server and client alike (no hydration mismatch); the
  // ResizeObserver reports the real size on its first callback.
  const [view, setView] = useState({ w: 0, h: 0 });
  const [guests, setItems] = useState<SignatureRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [backupOn, setBackupOn] = useState<boolean | null>(null);
  /** null until we know whether backup wishes are on: the star must not open at the wrong level. */
  const [backup, setBackup] = useState<SignatureRow[] | null>(null);
  // Real wishes first: they always get their turn before a backup one.
  const items = useMemo(() => (backup?.length ? [...guests, ...backup] : guests), [guests, backup]);
  const [error, setError] = useState("");
  const [km, setKm] = useState(createKmState);
  const [wishWall, setWishWall] = useState<boolean | null>(null);
  const [burst, setBurst] = useState(0);

  // Charging frame. `released`: wishes that have had their turn on the wall
  // (null until the frame first opens); the last 20 are up, the rest are in the star.
  const [released, setReleased] = useState<ReadonlySet<string> | null>(null);
  /** Wishes that have reached the star (a wish counts when it lands, not when it takes off). */
  const [landed, setLanded] = useState(0);
  const [motions, setMotions] = useState<ReadonlyMap<string, WishMotion>>(() => new Map());
  const [absorbing, setAbsorbing] = useState<Absorbing[]>([]);

  // Unleashed frame.
  const [full, setFull] = useState<"off" | "charge" | "open">("off");
  const [fullLayout, setFullLayout] = useState<FullLayout | null>(null);
  const [flare, setFlare] = useState(false);
  const [burstIds, setBurstIds] = useState<ReadonlySet<string>>(() => new Set());

  const seenIdsRef = useRef<Set<string>>(new Set());
  const admittedAtRef = useRef(new Map<string, number>());
  const guestsRef = useRef<SignatureRow[]>([]);
  const itemsRef = useRef<SignatureRow[]>([]);
  const pendingRef = useRef<SignatureRow[]>([]);
  const rafRef = useRef(0);
  const loadedRef = useRef(false);
  const timeoutsRef = useRef<Set<number>>(new Set());
  const stageRef = useRef<boolean | null>(null);
  const unleashRef = useRef<boolean | null>(null);
  const openTimerRef = useRef(0);
  /** The star has been unleashed, by the admin or by filling up. */
  const fullRef = useRef(false);
  const releasedRef = useRef<Set<string> | null>(null);
  /** Show every wish as already in the star (page reload, or back from a later frame). */
  const catchUpRef = useRef(true);
  const boxesRef = useRef(new Map<string, Box>());
  const spotUntilRef = useRef<number[]>([]);

  function later(fn: () => void, ms: number) {
    const id = window.setTimeout(() => {
      timeoutsRef.current.delete(id);
      fn();
    }, ms);
    timeoutsRef.current.add(id);
    return id;
  }

  useEffect(() => {
    const pending = timeoutsRef.current;
    return () => {
      for (const id of pending) window.clearTimeout(id);
      pending.clear();
    };
  }, []);

  useEffect(() => {
    const node = mainRef.current;
    if (!node) {
      return;
    }
    const observer = new ResizeObserver((entries) => {
      setView({
        w: Math.round(entries[0]?.contentRect.width ?? 0),
        h: Math.round(entries[0]?.contentRect.height ?? 0),
      });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Decode the big art up front so the first Key Moment / stage swap does not
  // stall on a 3584×896 image decode.
  useEffect(() => {
    for (const src of LED_ART) {
      const img = new Image();
      img.src = src;
      void img.decode().catch(() => {});
    }
  }, []);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  /** The star swallows the last wishes, flares, and lets every wish out. */
  const unleash = useEffectEvent(() => {
    fullRef.current = true;
    setFullLayout(null);
    setFull("charge");
    setFlare(true);
    later(() => setFlare(false), CHARGE_MS + 900);
    openTimerRef.current = later(() => {
      setBurstIds(new Set(itemsRef.current.map((row) => row.id)));
      setFull("open");
    }, CHARGE_MS);
  });

  /** Straight to the open wall, without the show (page reload). */
  function openNow() {
    fullRef.current = true;
    setFullLayout(null);
    setFull("open");
  }

  /** Back to charging. A full star empties and fills again from the first wish. */
  function restart() {
    window.clearTimeout(openTimerRef.current);
    fullRef.current = false;
    setFull("off");
    catchUpRef.current = itemsRef.current.length < LED_TARGET_WISHES;
    releasedRef.current = null;
    setReleased(null);
    setLanded(0);
  }

  useEffect(() => subscribeKeyMoment(setBackupOn, "wish_backup"), []);
  useEffect(() => {
    if (!loaded || backupOn === null) {
      return;
    }
    const id = window.setTimeout(
      () => setBackup(backupOn ? backupRows(guestsRef.current.length) : []),
      0,
    );
    return () => window.clearTimeout(id);
  }, [backupOn, loaded]);

  useEffect(
    () =>
      subscribeKeyMoment((active) => {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        setKm((state) => reduceKm(state, { type: "signal", active, reducedMotion: reduced }));
      }),
    [],
  );

  useEffect(
    () =>
      subscribeKeyMoment((active) => {
        const prev = stageRef.current;
        stageRef.current = active;
        setWishWall(active);
        if (prev === null) {
          // Opened on the QR: later the star charges from empty, for all to see.
          if (!active) catchUpRef.current = false;
          return;
        }
        if (!active && fullRef.current) {
          // The show already ran: the next one starts from an empty star.
          restart();
        }
        if (prev !== active) {
          setBurst((n) => n + 1);
          later(() => setBurst(0), STAGE_BURST_MS);
        }
      }, "wish_wall"),
    [],
  );

  useEffect(
    () =>
      subscribeKeyMoment((active) => {
        const prev = unleashRef.current;
        unleashRef.current = active;
        if (prev === active || fullRef.current === active) {
          return;
        }
        if (!active) {
          restart();
        } else if (prev === null) {
          openNow();
        } else {
          unleash();
        }
      }, "wish_burst"),
    [],
  );

  useEffect(() => {
    const delay = km.phase === "fly" ? flyMs : kmPhaseDelay(km.phase);
    if (delay == null) {
      return;
    }
    const generation = km.generation;
    const id = window.setTimeout(() => {
      setKm((state) => reduceKm(state, { type: "advance", generation }));
    }, delay);
    return () => window.clearTimeout(id);
  }, [km.phase, km.generation, flyMs]);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe = () => {};

    function flushPending() {
      rafRef.current = 0;
      if (cancelled) {
        pendingRef.current = [];
        return;
      }
      const batch = pendingRef.current;
      pendingRef.current = [];
      if (batch.length === 0) {
        return;
      }
      const nextItems = mergeAdmitBatch(guestsRef.current, batch);
      guestsRef.current = nextItems;
      setItems(nextItems);
    }

    function admit(row: SignatureRow) {
      if (!row?.id || seenIdsRef.current.has(row.id)) {
        return;
      }
      seenIdsRef.current.add(row.id);
      admittedAtRef.current.set(row.id, Date.now());
      pendingRef.current.push(row);
      if (!rafRef.current) {
        rafRef.current = window.requestAnimationFrame(flushPending);
      }
    }

    function remove(id: string) {
      seenIdsRef.current.delete(id);
      admittedAtRef.current.delete(id);
      pendingRef.current = pendingRef.current.filter((row) => row.id !== id);
      const nextItems = guestsRef.current.filter((item) => item.id !== id);
      guestsRef.current = nextItems;
      setItems(nextItems);
    }

    async function pullSnapshot() {
      const started = Date.now();
      const rows = await listSignatures();
      if (cancelled) {
        return;
      }
      const keep: string[] = [];
      for (const [id, at] of admittedAtRef.current) {
        if (at >= started) {
          keep.push(id);
        }
      }
      const next = reconcileSignatureSnapshot(guestsRef.current, rows, keep);
      loadedRef.current = true;
      setLoaded(true);
      seenIdsRef.current = new Set(next.map((row) => row.id));
      guestsRef.current = next;
      setItems(next);
    }

    async function start() {
      // Subscribe first, then fetch + merge/dedupe so rows arriving
      // during the initial read are not dropped.
      unsubscribe = subscribeSignatures(
        (row) => admit(row),
        (id) => remove(id),
        {
          onReconnect: () => {
            void pullSnapshot().catch(() => {
              // Keep the current wall; the next event or reconnect retries.
            });
          },
        },
      );

      try {
        await pullSnapshot();
        if (!cancelled) {
          setError("");
        }
      } catch {
        if (!cancelled) {
          setError(event.wallError);
        }
      }
    }

    void start();

    return () => {
      cancelled = true;
      unsubscribe();
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      pendingRef.current = [];
    };
  }, []);

  // Charging: bring waiting wishes up a few at a time. Past 20, each one sends
  // the oldest wish on the wall flying into the star and takes its place.
  const charging = wishWall === true && backup !== null && full === "off" && km.phase === "idle";
  useEffect(() => {
    if (!charging) {
      return;
    }

    function open(ids: string[]) {
      if (catchUpRef.current && ids.length >= LED_TARGET_WISHES) {
        openNow();
      }
      const start = catchUpRef.current ? ids : ids.slice(0, LED_MAX_VISIBLE);
      catchUpRef.current = false;
      releasedRef.current = new Set(start);
      setReleased(releasedRef.current);
      setLanded(absorbedCount(start.length));
      setMotions(
        new Map(
          start
            .slice(-LED_MAX_VISIBLE)
            .map((id, i) => [id, { name: "pop", delay: 500 + i * POP_STAGGER_MS }]),
        ),
      );
    }

    function step() {
      if (!loadedRef.current) {
        return;
      }
      const ids = itemsRef.current.map((row) => row.id);
      const before = releasedRef.current;
      if (!before || catchUpRef.current) {
        open(ids);
        resumeAt = ids.length > 0 ? Date.now() + FIRST_RELEASE_WAIT_MS : 0;
        return;
      }
      if (!autoTimer && absorbedCount(ids.filter((id) => before.has(id)).length) >= ENERGY_FULL_WISHES) {
        // Full: once the last wish has landed and been seen, it goes by itself.
        autoTimer = window.setTimeout(() => unleash(), Math.max(0, ABSORB_MS + FULL_HOLD_MS - RELEASE_MS));
      }
      const waiting = ids.filter((id) => !before.has(id));
      if (autoTimer || waiting.length === 0 || Date.now() < resumeAt) {
        return;
      }
      const arriving = waiting.slice(0, releaseStep(waiting.length));
      const after = new Set([...before, ...arriving]);
      // In order of appearance, so the oldest on screen is the one to leave.
      const here = new Set(ids);
      const upBefore = [...before].filter((id) => here.has(id)).slice(-LED_MAX_VISIBLE);
      const seen = [...after].filter((id) => here.has(id));
      const upAfter = new Set(seen.slice(-LED_MAX_VISIBLE));
      const rows = new Map(itemsRef.current.map((row) => [row.id, row]));
      const leaving = upBefore
        .filter((id) => !upAfter.has(id))
        .flatMap((id, i) => {
          const row = rows.get(id);
          const box = boxesRef.current.get(id);
          return row && box ? [{ row, box, tier: rowTier(row), delay: i * POP_STAGGER_MS }] : [];
        });
      if (leaving.length > 0) {
        const gone = new Set(leaving.map((x) => x.row.id));
        const total = absorbedCount(seen.length);
        setAbsorbing((prev) => [...prev, ...leaving]);
        later(() => setLanded(total), ABSORB_MS - 180);
        later(
          () => setAbsorbing((prev) => prev.filter((x) => !gone.has(x.row.id))),
          ABSORB_MS + leaving.length * POP_STAGGER_MS + 700,
        );
      }
      // One or two at a time get a big glowing entrance; a rush just pops up.
      const now = Date.now();
      spotUntilRef.current = spotUntilRef.current.filter((t) => t > now);
      const spot = arriving.length <= SPOTLIGHT_MAX - spotUntilRef.current.length;
      if (spot) {
        spotUntilRef.current.push(...arriving.map(() => now + SPOTLIGHT_MS));
      }
      const wait = leaving.length > 0 ? POP_AFTER_ABSORB_MS : 0;
      setMotions((prev) => {
        const next = new Map([...prev].filter(([id]) => upAfter.has(id)));
        arriving.forEach((id, i) =>
          next.set(id, { name: spot ? "spot" : "pop", delay: wait + i * POP_STAGGER_MS }),
        );
        return next;
      });
      releasedRef.current = after;
      setReleased(after);
    }

    let resumeAt = 0;
    let autoTimer = 0;
    const first = window.setTimeout(step, 0);
    const timer = window.setInterval(step, RELEASE_MS);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(autoTimer);
      window.clearInterval(timer);
    };
  }, [charging]);

  // Unleashed: place every wish. Runs just after the star starts charging, so
  // the work is hidden behind animations that live on the GPU.
  const fullOn = full !== "off";
  useEffect(() => {
    if (!fullOn || items.length === 0) {
      return;
    }
    const id = window.setTimeout(() => {
      setFullLayout((prev) => {
        const art = items.length <= FULL_ART_MAX;
        const sized = items.map((row) => {
          if (art) {
            const tier = rowTier(row);
            return { id: row.id, w: PILL_WIDTH * tier, h: PILL_HEIGHT * tier };
          }
          return { id: row.id, ...chipSize(ledWishText(row.message)) };
        });
        const keep = prev?.art === art ? prev : null;
        return { ...layoutScatter(sized, art ? FULL_ART_SCALE : FULL_CHIP_SCALE, keep), art };
      });
    }, 150);
    return () => window.clearTimeout(id);
  }, [fullOn, items]);

  const shown = useMemo(() => {
    const rows = new Map(items.map((row) => [row.id, row]));
    const all = released ? [...released].flatMap((id) => rows.get(id) ?? []) : [];
    return { rows: all.slice(-LED_MAX_VISIBLE), absorbed: absorbedCount(all.length) };
  }, [items, released]);

  // Pill size per wish: the smallest tier that holds all its words, bumped
  // up if the rendered text still overflows (see the check below).
  const [tierBump, setTierBump] = useState<ReadonlyMap<string, number>>(() => new Map());
  const slotItems = useMemo<SlotItem[]>(
    () => shown.rows.map((row) => ({ id: row.id, tier: Math.max(rowTier(row), tierBump.get(row.id) ?? 0) })),
    [shown.rows, tierBump],
  );

  // Each pill keeps its slot from the last layout, so nothing reshuffles.
  const [slotMemo, setSlotMemo] = useState({ items: [] as SlotItem[], layout: EMPTY_SLOTS });
  let slots = slotMemo.layout;
  if (slotMemo.items !== slotItems) {
    slots = layoutSlots(slotItems, slotMemo.layout);
    setSlotMemo({ items: slotItems, layout: slots });
  }
  const boxById = useMemo(() => new Map(slots.boxes.map((box) => [box.id, box])), [slots]);
  const tierById = useMemo(() => new Map(slotItems.map((x) => [x.id, x.tier])), [slotItems]);

  useEffect(() => {
    boxesRef.current = boxById;
  }, [boxById]);

  // Safety net for the text estimate: once fonts are in, any pill whose words
  // still overflow moves up one size. Text is never cut or shortened.
  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    void document.fonts.ready.then(() => {
      if (cancelled) return;
      raf = window.requestAnimationFrame(() => {
        const bump = new Map<string, number>();
        mainRef.current?.querySelectorAll<HTMLElement>(".led-pills article[data-wish-id]").forEach((el) => {
          const copy = el.querySelector<HTMLElement>(".led-pill-copy");
          if (!copy || copy.clientHeight === 0) return;
          if (copy.scrollHeight > copy.clientHeight + 1 || copy.scrollWidth > copy.clientWidth + 1) {
            const id = el.dataset.wishId ?? "";
            const now = tierById.get(id) ?? 1;
            const up = nextTier(now);
            if (up > now) bump.set(id, up);
          }
        });
        if (bump.size) setTierBump((prev) => new Map([...prev, ...bump]));
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [slots, tierById]);

  const fit = fitStage(view.w, view.h);
  const phase: KmPhase = km.phase;
  const flying = phase === "fly";
  const showWishes = wishWall === true;
  const showQr = wishWall === false;
  // Wishes are gone after they gather: drop their layers so the flash stays light.
  // Mounted at take-off and kept until the frame changes (it draws nothing on reload).
  const [fxOn, setFxOn] = useState(false);
  if (fxOn !== (flying || (fxOn && phase !== "idle"))) setFxOn(!fxOn);
  const wishesGone = phase === "flash" || phase === "video";
  const showPills = showWishes && full !== "open" && !wishesGone;
  const showFull = showWishes && full === "open" && !wishesGone;
  const level = fullOn || phase !== "idle" ? 1 : energyLevel(Math.min(landed, shown.absorbed));
  const rewardOn = kmRewardVisible(phase);
  const stage = wishWall == null ? "loading" : !showWishes ? "qr" : fullOn ? `full-${full}` : "energy";

  const rowById = useMemo(() => new Map(items.map((row) => [row.id, row])), [items]);

  /** How a wish leaves for +100 S-REWARD, in step with components/LedRewardFx. */
  function gather(box: Rect): WishMotion {
    const far = starDistance(box.left + box.width / 2, box.top + box.height / 2);
    if (rewardStyle === "gold") {
      return { name: "crumble", delay: far * 450, duration: 900 };
    }
    if (rewardStyle === "beams") {
      const wave = Math.floor(((box.left * 7 + box.top * 13) % 100) / 14.3);
      return { name: "shoot", delay: (wave / 7) * (flyMs - 1100), duration: 620 };
    }
    return { name: "vortex", delay: far * 500, duration: flyMs - 950 };
  }

  const flyBoxes: readonly Rect[] = full === "open" ? (fullLayout?.boxes ?? []) : slots.boxes;
  const look = useMemo(
    () => ({
      energy: rewardOn ? 1 : showWishes ? level : 0,
      // Softer behind the open wall, so the wishes stay easy to read.
      aura: rewardOn || (full === "open" && !flying) ? 0.45 : showWishes ? 1 : 0,
      boost: full === "charge" ? 0.6 : flying ? 0.6 : rewardOn ? 0.35 : 0,
    }),
    [rewardOn, showWishes, level, full, flying],
  );

  return (
    <main
      ref={mainRef}
      data-km-phase={phase}
      data-led-stage={stage}
      className="relative h-dvh w-screen overflow-hidden bg-[#030a24] text-cream"
      style={{ ["--km-fly-ms"]: `${flyMs}ms`, ["--charge-ms"]: `${CHARGE_MS}ms` } as CSSProperties}
    >
      <div
        className="led-stage absolute top-0 left-0 origin-top-left overflow-hidden"
        style={{
          width: STAGE_WIDTH,
          height: STAGE_HEIGHT,
          transform: `translate3d(${fit.x}px, ${fit.y}px, 0) scale(${fit.scale})`,
          visibility: fit.scale > 0 ? "visible" : "hidden",
        }}
      >
        <div className="absolute inset-0 z-10">
          {/* eslint-disable @next/next/no-img-element */}
          <img
            src={event.ledBackgroundSrc}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full"
            draggable={false}
          />
          <img
            src={event.ledLightSrc}
            alt=""
            className="pointer-events-none absolute"
            style={rectStyle(LIGHT_RECT)}
            draggable={false}
          />
          <LedBackdrop look={look} scale={fit.scale} />

          <div
            className={`led-star absolute ${showQr ? "is-on" : "is-off"}`}
            style={rectStyle(STAR_QR_RECT)}
          >
            <img
              src={event.ledStarQrSrc}
              alt=""
              className="pointer-events-none h-full w-full"
              draggable={false}
            />
            <LedStarGlint src={event.ledStarQrSrc} />
          </div>
          <div
            className={`led-star led-qr absolute flex items-center justify-center rounded-[22px] bg-white ${showQr ? "is-on" : "is-off"}`}
            style={rectStyle(QR_RECT)}
          >
            <QRCodeSVG value={signUrl} size={QR_RECT.width - 30} level="M" />
          </div>

          <LedEnergyStar
            on={showWishes && !rewardOn}
            level={level}
            mode={flying ? rewardStyle : full === "charge" ? "charge" : "idle"}
          />
          {/* eslint-enable @next/next/no-img-element */}

          {burst ? (
            <div
              key={burst}
              className="led-burst"
              aria-hidden
              style={{ left: STAR_CENTER.cx - 300, top: STAR_CENTER.cy - 300 }}
            />
          ) : null}

          {/* One ring per step: a stack of them would hide the star filling up. */}
          {absorbing.filter((x) => x.delay === 0).map((x) => (
            <span
              key={`hit-${x.row.id}`}
              className="led-hit"
              aria-hidden
              style={{
                left: STAR_CENTER.cx - 420,
                top: STAR_CENTER.cy - 420,
                animationDelay: `${x.delay + ABSORB_MS - 180}ms`,
              }}
            />
          ))}

          {showPills ? (
            <div className="led-pills absolute inset-0 z-20">
              {absorbing.map((x) => (
                <WishAt
                  key={`in-${x.row.id}`}
                  box={x.box}
                  float={false}
                  z={4}
                  motion={{ name: "absorb", delay: x.delay, duration: ABSORB_MS }}
                >
                  <LedPill row={x.row} tier={x.tier} />
                </WishAt>
              ))}
              {shown.rows.map((row) => {
                const box = boxById.get(row.id);
                if (!box) {
                  return null;
                }
                const motion: WishMotion | null = flying
                  ? gather(box)
                  : full === "charge"
                    ? { name: "gather", delay: 0, duration: CHARGE_MS * 0.7 }
                    : (motions.get(row.id) ?? null);
                return (
                  <WishAt
                    key={row.id}
                    id={row.id}
                    box={box}
                    motion={motion}
                    z={motion?.name === "spot" ? 5 : 2}
                  >
                    <LedPill row={row} tier={tierById.get(row.id) ?? 1} />
                  </WishAt>
                );
              })}
            </div>
          ) : null}

          {showFull && fullLayout ? (
            <div className="led-full absolute inset-0 z-20">
              {fullLayout.boxes.map((box, i) => {
                const row = rowById.get(box.id);
                if (!row) {
                  return null;
                }
                const far = starDistance(box.left + box.width / 2, box.top + box.height / 2);
                const motion: WishMotion = flying
                  ? gather(box)
                  : burstIds.has(box.id)
                    ? { name: "out", delay: Math.round(far * BURST_SPREAD_MS), duration: BURST_OUT_MS }
                    : { name: "pop", delay: burstIds.size === 0 ? (i % 40) * 20 : 0 };
                return (
                  <WishAt
                    key={box.id}
                    id={box.id}
                    box={box}
                    motion={motion}
                    float={fullLayout.boxes.length <= FULL_FLOAT_MAX}
                  >
                    {fullLayout.art ? (
                      <LedPill row={row} tier={rowTier(row)} />
                    ) : (
                      <LedChip row={row} scale={fullLayout.scale} />
                    )}
                  </WishAt>
                );
              })}
            </div>
          ) : null}

          {full === "charge" ? <GatheringSparks /> : null}

          {error ? (
            <p className="absolute bottom-6 left-8 z-30 text-2xl text-cream/70">{error}</p>
          ) : null}
        </div>

        {rewardOn ? (
          <div className={`led-reward absolute inset-0 z-20 led-reward-${phase === "crossfade" ? "fade" : rewardStyle}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={event.ledRewardBurstSrc}
              alt=""
              className="led-reward-idle pointer-events-none absolute"
              style={rectStyle(REWARD_RECT)}
              draggable={false}
            />
          </div>
        ) : null}

        {flying || fxOn ? (
          <LedRewardFx key={km.generation} style={rewardStyle} from={flyBoxes} scale={fit.scale} />
        ) : null}

        {flare ? (
          <div
            className="led-flash led-flare"
            aria-hidden
            style={{ left: STAR_CENTER.cx - 300, top: STAR_CENTER.cy - 300 }}
          />
        ) : null}
      </div>
    </main>
  );
}

/** Gold light drawn into the star while it charges. Same spiral as the wishes. */
const SPARKS = Array.from({ length: 48 }, (_, i) => {
  const angle = i * 2.39996;
  const reach = 420 + ((i * 97) % 700);
  return {
    x: Math.cos(angle) * reach * 1.7,
    y: Math.sin(angle) * reach * 0.6,
    size: 8 + ((i * 7) % 14),
    delay: (i * 137) % 900,
  };
});

function GatheringSparks() {
  return (
    <div className="pointer-events-none absolute z-10" aria-hidden style={{ left: STAR_CENTER.cx, top: STAR_CENTER.cy }}>
      {SPARKS.map((s, i) => (
        <span
          key={i}
          className="led-spark-in"
          style={{
            left: s.x,
            top: s.y,
            width: s.size,
            height: s.size,
            transformOrigin: `${-s.x}px ${-s.y}px`,
            animationDelay: `${s.delay}ms`,
          }}
        />
      ))}
    </div>
  );
}
