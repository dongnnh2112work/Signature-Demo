"use client";

import { QRCodeSVG } from "qrcode.react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { RasterSvg } from "@/components/RasterSvg";
import { event } from "@/lib/event";
import { subscribeKeyMoment } from "@/lib/key-moment/client";
import {
  KM_EASE_IN,
  KM_FLASH_MS,
  KM_FLASH_PEAK_MS,
  KM_FLY_DURATION_MS,
  KM_FLY_MS,
  KM_FLY_SCALE,
  createKmState,
  kmCardFlyTarget,
  kmFlashVisible,
  kmFlyDelay,
  kmPhaseDelay,
  kmRewardVisible,
  kmWallVisible,
  reduceKm,
  type KmPhase,
} from "@/lib/key-moment/sequence";
import { LedBeams, LedDust, LedStarGlint, LedStreakSweep } from "@/components/LedAmbient";
import { centersOf, layoutLed, ledBaseScale, type LedItem } from "@/lib/led/ledLayout";
import { LED_ROTATE_MS, pickVisible } from "@/lib/led/rotation";
import {
  LIGHT_RECT,
  PILL_HEIGHT,
  PILL_WIDTH,
  QR_RECT,
  REVEAL_MS,
  SPOTLIGHT_MAX,
  SPOTLIGHT_MS,
  STAGE_BURST_MS,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  STAR_CENTER,
  STAR_QR_RECT,
  STAR_RECT,
  fitStage,
  pillSide,
  revealDelay,
} from "@/lib/led/stage";
import {
  listSignatures,
  subscribeSignatures,
} from "@/lib/signatures/client";
import {
  WISH_ENTER_MS,
  mergeAdmitBatch,
  shouldAnimateEntrance,
} from "@/lib/signatures/entrance";
import type { Box, Rect } from "@/lib/signatures/layout";
import { reconcileSignatureSnapshot } from "@/lib/signatures/pages";
import type { SignatureRow } from "@/lib/supabase/types";
import { ledWishText, nextTier, wishTier } from "@/lib/led/wishText";

const LEAVE_MS = 700;
const SWAP_IN_MS = 1200;
const LED_ART = [
  event.ledBackgroundSrc,
  event.ledLightSrc,
  event.ledStarSrc,
  event.ledStarQrSrc,
  event.ledPillLeftSrc,
  event.ledPillRightSrc,
  event.ledRewardSrc,
];

function rectStyle(rect: Rect): CSSProperties {
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

type PillMotion = "spot" | "pop" | null;

/**
 * One wish as the red pill from the PSD. Type sizes are the same on every
 * pill; a long wish gets a bigger pill (`tier`) and is always shown in full.
 */
function LedWish({
  id,
  message,
  svg,
  tier,
  motion,
  motionStyle,
}: {
  id: string;
  message: string;
  svg?: string;
  tier: number;
  motion: PillMotion;
  motionStyle?: CSSProperties;
}) {
  const side = pillSide(id);
  const text = ledWishText(message);
  const motionClass = motion === "spot" ? " led-spot" : motion === "pop" ? " led-pop" : "";
  return (
    <div
      className={`led-pill led-pill-${side}${motionClass}`}
      style={
        {
          ["--pill-k"]: tier,
          // The spotlight grows a pill to ~1.45× of a standard pill, whatever its tier.
          ["--spot-max"]: 1 + 0.45 / tier,
          ["--spot-hold"]: 1 + 0.35 / tier,
          ...motionStyle,
        } as CSSProperties
      }
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={side === "left" ? event.ledPillLeftSrc : event.ledPillRightSrc}
        alt=""
        className="led-pill-art"
        draggable={false}
      />
      <div className="led-pill-copy">
        {message ? (
          text.mode === "body" ? (
            <p className="led-pill-body">{text.text}</p>
          ) : (
            <>
              <p className="led-pill-title">{text.title || "…"}</p>
              {text.subtitle ? <p className="led-pill-sub">{text.subtitle}</p> : null}
            </>
          )
        ) : svg ? (
          <RasterSvg svg={svg} className="h-full w-full object-contain" />
        ) : (
          <p className="led-pill-title">…</p>
        )}
      </div>
    </div>
  );
}

/** Offset (in the pill's own, unscaled units) from its place to the star centre. */
function fromStar(box: Box): CSSProperties {
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  return {
    ["--fx"]: `${(STAR_CENTER.cx - cx) / box.scale}px`,
    ["--fy"]: `${(STAR_CENTER.cy - cy) / box.scale}px`,
  } as CSSProperties;
}

type Props = {
  /** Guest sign-in URL encoded in the QR inside the star. */
  signUrl: string;
};

export function SignatureWall({ signUrl }: Props) {
  const mainRef = useRef<HTMLElement>(null);
  // Start at 0 on server and client alike (no hydration mismatch); the
  // ResizeObserver reports the real size on its first callback.
  const [view, setView] = useState({ w: 0, h: 0 });
  const [items, setItems] = useState<SignatureRow[]>([]);
  const [entering, setEntering] = useState<string[]>([]);
  const [spotlight, setSpotlight] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [km, setKm] = useState(createKmState);
  const [flyNow, setFlyNow] = useState(false);
  const [wishWall, setWishWall] = useState<boolean | null>(null);
  const [burst, setBurst] = useState(0);
  const [reveal, setReveal] = useState(0);
  const [tick, setTick] = useState(0);
  const [swapIn, setSwapIn] = useState<string[]>([]);
  const [ghosts, setGhosts] = useState<{ row: SignatureRow; box: Box }[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const admittedAtRef = useRef(new Map<string, number>());
  const itemsRef = useRef<SignatureRow[]>([]);
  const timeoutsRef = useRef<Set<number>>(new Set());
  const pendingRef = useRef<SignatureRow[]>([]);
  const rafRef = useRef(0);
  const primedRef = useRef(false);
  const stageRef = useRef<boolean | null>(null);
  const visibleRef = useRef<string[]>([]);
  const boxesRef = useRef(new Map<string, Box>());
  const spotlightRef = useRef<string[]>([]);
  const tickRef = useRef(0);

  function later(fn: () => void, ms: number) {
    const id = window.setTimeout(() => {
      timeoutsRef.current.delete(id);
      fn();
    }, ms);
    timeoutsRef.current.add(id);
  }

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
        if (prev === null || prev === active) {
          return;
        }
        // A real switch (not first load): burst at the star, then wishes pop out.
        setBurst((n) => n + 1);
        later(() => setBurst(0), STAGE_BURST_MS);
        if (active) {
          setReveal((n) => n + 1);
          later(() => setReveal(0), REVEAL_MS);
        }
      }, "wish_wall"),
    [],
  );

  // Two frames after entering "fly", swap every card to its target transform
  // so the CSS transition runs from the resting pose.
  useEffect(() => {
    if (km.phase !== "fly") {
      return;
    }
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => setFlyNow(true));
    });
    return () => {
      window.cancelAnimationFrame(outer);
      window.cancelAnimationFrame(inner);
      setFlyNow(false);
    };
  }, [km.phase]);

  useEffect(() => {
    const delay = kmPhaseDelay(km.phase);
    if (delay == null) {
      return;
    }
    const generation = km.generation;
    const id = window.setTimeout(() => {
      setKm((state) => reduceKm(state, { type: "advance", generation }));
    }, delay);
    return () => window.clearTimeout(id);
  }, [km.phase, km.generation]);

  // Rotate older wishes while the wall is idle; leavers fade out in place.
  const rotating = wishWall === true && km.phase === "idle";
  useEffect(() => {
    if (!rotating) {
      return;
    }
    const timer = window.setInterval(() => {
      const next = tickRef.current + 1;
      tickRef.current = next;
      const ids = itemsRef.current.map((row) => row.id);
      const now = new Set(pickVisible(ids, next));
      const leaving = visibleRef.current.filter((id) => !now.has(id));
      const arriving = [...now].filter((id) => !visibleRef.current.includes(id));
      const rows = new Map(itemsRef.current.map((row) => [row.id, row]));
      const out = leaving.flatMap((id) => {
        const row = rows.get(id);
        const box = boxesRef.current.get(id);
        return row && box ? [{ row, box }] : [];
      });
      if (out.length) {
        setGhosts((g) => [...g, ...out]);
        later(() => setGhosts((g) => g.filter((x) => !leaving.includes(x.row.id))), LEAVE_MS);
      }
      if (arriving.length) {
        // Fade in after the old wish has mostly faded out.
        setSwapIn((e) => [...e, ...arriving]);
        later(() => setSwapIn((e) => e.filter((id) => !arriving.includes(id))), SWAP_IN_MS);
      }
      setTick(next);
    }, LED_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [rotating]);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe = () => {};

    function markEntering(ids: string[], live: boolean) {
      if (ids.length === 0) {
        return;
      }
      // Live arrivals from guests get the spotlight (a few at a time).
      const room = Math.max(0, SPOTLIGHT_MAX - spotlightRef.current.length);
      const spot = live ? ids.slice(-room) : [];
      if (spot.length) {
        spotlightRef.current = [...spotlightRef.current, ...spot];
        setSpotlight(spotlightRef.current);
        later(() => {
          spotlightRef.current = spotlightRef.current.filter((id) => !spot.includes(id));
          setSpotlight(spotlightRef.current);
        }, SPOTLIGHT_MS);
      }
      const animated = ids
        .filter((id) => !spot.includes(id))
        .filter((_, index) => shouldAnimateEntrance(index));
      if (animated.length === 0) {
        return;
      }
      setEntering((prev) => [...prev, ...animated]);
      later(() => {
        setEntering((prev) => prev.filter((id) => !animated.includes(id)));
      }, WISH_ENTER_MS);
    }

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
      const nextItems = mergeAdmitBatch(itemsRef.current, batch);
      itemsRef.current = nextItems;
      setItems(nextItems);
      markEntering(batch.map((row) => row.id), true);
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
      const nextItems = itemsRef.current.filter((item) => item.id !== id);
      itemsRef.current = nextItems;
      setItems(nextItems);
      setEntering((prev) => prev.filter((item) => item !== id));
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
      const next = reconcileSignatureSnapshot(itemsRef.current, rows, keep);
      const fresh = primedRef.current
        ? next.filter((row) => !seenIdsRef.current.has(row.id)).map((row) => row.id)
        : [];
      primedRef.current = true;
      seenIdsRef.current = new Set(next.map((row) => row.id));
      itemsRef.current = next;
      setItems(next);
      markEntering(fresh, true);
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

    const pending = timeoutsRef.current;
    return () => {
      cancelled = true;
      unsubscribe();
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      pendingRef.current = [];
      for (const timeout of pending) {
        window.clearTimeout(timeout);
      }
      pending.clear();
    };
  }, []);

  const visibleIds = useMemo(
    () => pickVisible(items.map((item) => item.id), tick),
    [items, tick],
  );

  // Pill size per wish: the smallest tier that holds all its words, bumped
  // up if the rendered text still overflows (see the check below).
  const [tierBump, setTierBump] = useState<ReadonlyMap<string, number>>(() => new Map());
  const tierOf = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of items) {
      const base = row.message ? wishTier(ledWishText(row.message)) : 1;
      map.set(row.id, Math.max(base, tierBump.get(row.id) ?? 0));
    }
    return map;
  }, [items, tierBump]);

  const ledItems = useMemo<LedItem[]>(
    () => visibleIds.map((id) => ({ id, tier: tierOf.get(id) ?? 1 })),
    [visibleIds, tierOf],
  );
  const baseScale = ledBaseScale(visibleIds.length);

  // Layout runs in PSD pixels; the whole stage is scaled to the screen. Each
  // pill keeps its place from the last layout while it still fits, so new,
  // rotating or removed wishes never reshuffle the wall.
  const [ledMemo, setLedMemo] = useState({
    items: [] as LedItem[],
    scale: 0,
    boxes: [] as Box[],
  });
  let ledBoxes = ledMemo.boxes;
  if (ledMemo.items !== ledItems || ledMemo.scale !== baseScale) {
    ledBoxes = layoutLed(ledItems, centersOf(ledMemo.boxes), baseScale);
    setLedMemo({ items: ledItems, scale: baseScale, boxes: ledBoxes });
  }
  const boxById = useMemo(() => new Map(ledBoxes.map((box) => [box.id, box])), [ledBoxes]);

  // Safety net for the text estimate: once fonts are in, any pill whose words
  // still overflow moves up one size. Text is never cut or shortened.
  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    void document.fonts.ready.then(() => {
      if (cancelled) return;
      raf = window.requestAnimationFrame(() => {
        const root = mainRef.current;
        if (!root) return;
        const bump = new Map<string, number>();
        root.querySelectorAll<HTMLElement>("article[data-wish-id]").forEach((el) => {
          const copy = el.querySelector<HTMLElement>(".led-pill-copy");
          if (!copy || copy.clientHeight === 0) return;
          if (copy.scrollHeight > copy.clientHeight + 1 || copy.scrollWidth > copy.clientWidth + 1) {
            const id = el.dataset.wishId ?? "";
            const now = tierOf.get(id) ?? 1;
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
  }, [ledBoxes, tierOf]);

  useEffect(() => {
    visibleRef.current = visibleIds;
    boxesRef.current = boxById;
  }, [visibleIds, boxById]);

  const enteringIds = useMemo(() => new Set(entering), [entering]);
  const swapInIds = useMemo(() => new Set(swapIn), [swapIn]);
  const spotIds = useMemo(() => new Set(spotlight), [spotlight]);
  const fit = fitStage(view.w, view.h);
  const phase: KmPhase = km.phase;
  const flying = phase === "fly";
  const returning = phase === "idle" && km.generation > 0;
  const showWishes = wishWall === true;
  const showQr = wishWall === false;
  // Pills are gone after the fly: drop their layers so the flash stays light.
  const pillsHidden = phase === "flash" || phase === "video";
  const flyTarget = kmCardFlyTarget(STAR_CENTER, PILL_WIDTH, PILL_HEIGHT);
  const maxFlyDist = Math.hypot(STAGE_WIDTH, STAGE_HEIGHT) / 2;
  const wallClass = kmWallVisible(phase) ? "wall-scene-show" : "wall-scene-wait";
  const rewardOn = kmRewardVisible(phase);

  return (
    <main
      ref={mainRef}
      data-km-phase={phase}
      data-led-stage={wishWall == null ? "loading" : showWishes ? "wishes" : "qr"}
      className="relative h-dvh w-screen overflow-hidden bg-[#030a24] text-cream"
      style={{ ["--km-fly-ms"]: `${KM_FLY_MS}ms` } as CSSProperties}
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
        <div className={`wall-scene absolute inset-0 z-10 ${wallClass}`}>
          {/* eslint-disable @next/next/no-img-element */}
          <img
            src={event.ledBackgroundSrc}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full"
            draggable={false}
          />
          <LedBeams />
          <img
            src={event.ledLightSrc}
            alt=""
            className="led-light pointer-events-none absolute"
            style={rectStyle(LIGHT_RECT)}
            draggable={false}
          />
          <LedStreakSweep src={event.ledLightSrc} />
          <LedDust />

          <div
            className={`pointer-events-none absolute rounded-full${flying ? " km-glow-pulse" : " led-glow-breathe"}`}
            style={{
              left: STAR_CENTER.cx - 520,
              top: STAR_CENTER.cy - 520,
              width: 1040,
              height: 1040,
              background:
                "radial-gradient(circle, rgba(255,214,120,0.32) 0%, rgba(255,214,120,0.08) 40%, transparent 68%)",
              opacity: showWishes ? 1 : 0.7,
              transition: "opacity 0.9s ease",
            }}
          />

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

          <div
            data-km-logo
            className={`led-star absolute ${showWishes ? "is-on" : "is-off"}`}
            style={rectStyle(STAR_RECT)}
          >
            <img
              src={event.ledStarSrc}
              alt=""
              className={`pointer-events-none block h-full w-full${flying ? " km-logo-pulse" : ""}`}
              draggable={false}
            />
            {/* Kept mounted (hidden while flying) so returning never re-rasterises it. */}
            <LedStarGlint src={event.ledStarSrc} delay={-2} hidden={flying} />
          </div>
          {/* eslint-enable @next/next/no-img-element */}

          {burst ? (
            <div
              key={burst}
              className="led-burst"
              aria-hidden
              style={{ left: STAR_CENTER.cx - 300, top: STAR_CENTER.cy - 300 }}
            />
          ) : null}

          <div
            className="led-pills absolute inset-0 z-20"
            style={{
              // 0.001 keeps the pills painted while hidden (no first-reveal stall).
              opacity: showWishes ? 1 : 0.001,
              transition: showWishes ? "none" : "opacity 0.45s ease",
              display: pillsHidden ? "none" : undefined,
            }}
          >
            {ghosts.map(({ row, box }) => (
              <article
                key={`ghost-${row.id}`}
                className="wish-tile wish-leave pointer-events-none"
                style={{
                  width: PILL_WIDTH,
                  height: PILL_HEIGHT,
                  transform: `translate3d(${box.left + box.width / 2 - PILL_WIDTH / 2}px, ${box.top + box.height / 2 - PILL_HEIGHT / 2}px, 0) scale(${box.scale})`,
                }}
              >
                <LedWish
                  id={row.id}
                  message={row.message}
                  svg={row.svg}
                  tier={box.scale / Math.max(baseScale, 0.01)}
                  motion={null}
                />
              </article>
            ))}
            {items.map((item) => {
              const box = boxById.get(item.id);
              if (!box) {
                return null;
              }
              const cx = box.left + box.width / 2;
              const cy = box.top + box.height / 2;
              const restX = cx - PILL_WIDTH / 2;
              const restY = cy - PILL_HEIGHT / 2;
              const dist = Math.hypot(cx - STAR_CENTER.cx, cy - STAR_CENTER.cy);
              const delay = kmFlyDelay(dist, maxFlyDist);
              const flyTo = `translate3d(${flyTarget.x}px, ${flyTarget.y}px, 0) scale(${KM_FLY_SCALE})`;
              const rest = `translate3d(${restX}px, ${restY}px, 0) scale(${box.scale})`;
              const spot = !flying && spotIds.has(item.id);
              const pop = !flying && !spot && reveal > 0;
              const motion: PillMotion = spot ? "spot" : pop ? "pop" : null;
              const motionClass = flying
                ? " wish-tile-fly"
                : returning
                  ? " wish-tile-return"
                  : !motion && swapInIds.has(item.id)
                    ? " wish-enter wish-swap-in"
                    : !motion && enteringIds.has(item.id)
                      ? " wish-enter"
                      : "";
              return (
                <article
                  key={item.id}
                  data-wish-id={item.id}
                  className={`wish-tile pointer-events-none${motionClass}`}
                  style={{
                    width: PILL_WIDTH,
                    height: PILL_HEIGHT,
                    transform: flying && flyNow ? flyTo : rest,
                    opacity: flying && flyNow ? 0 : 1,
                    transitionDuration: flying ? `${KM_FLY_DURATION_MS}ms` : undefined,
                    transitionDelay: flying ? `${delay}ms` : undefined,
                    transitionTimingFunction: flying ? KM_EASE_IN : undefined,
                    zIndex: spot ? 5 : 2,
                  }}
                >
                  <div
                    className="wish-tile-inner"
                    style={{ animationDelay: `${-((box.left + box.top) % 7000)}ms` }}
                  >
                    <LedWish
                      id={item.id}
                      message={item.message}
                      svg={item.svg}
                      tier={tierOf.get(item.id) ?? 1}
                      motion={motion}
                      motionStyle={
                        motion
                          ? {
                              ...fromStar(box),
                              animationDelay: pop ? `${revealDelay(dist)}ms` : undefined,
                            }
                          : undefined
                      }
                    />
                  </div>
                </article>
              );
            })}
          </div>

          {error ? (
            <p className="absolute bottom-6 left-8 z-30 text-2xl text-cream/70">{error}</p>
          ) : null}
        </div>

        <div
          className={`led-reward wall-scene absolute inset-0 z-20 ${rewardOn ? "wall-scene-show" : "led-reward-off"}`}
          style={
            phase === "flash"
              ? { transition: `opacity 0.25s ease ${KM_FLASH_PEAK_MS}ms` }
              : undefined
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={event.ledRewardSrc}
            alt=""
            className={`pointer-events-none h-full w-full${rewardOn ? " led-reward-in" : ""}`}
            draggable={false}
          />
          {rewardOn ? (
            <div
              className="led-reward-glow"
              aria-hidden
              style={{ left: STAR_CENTER.cx - 400, top: STAR_CENTER.cy - 400 }}
            />
          ) : null}
        </div>

        {kmFlashVisible(phase) ? (
          <div
            className="led-flash"
            aria-hidden
            style={
              {
                left: STAR_CENTER.cx - 300,
                top: STAR_CENTER.cy - 300,
                ["--led-flash-ms"]: `${KM_FLASH_MS}ms`,
              } as CSSProperties
            }
          />
        ) : null}
      </div>
    </main>
  );
}
