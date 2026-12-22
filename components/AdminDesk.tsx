"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { FestiveBackdrop } from "@/components/FestiveBackdrop";
import { WishBanner } from "@/components/WishBanner";
import { event } from "@/lib/event";
import { setKeyMoment, subscribeKeyMoment } from "@/lib/key-moment/client";
import { EVENT_FLAGS, type EventFlag } from "@/lib/key-moment/flags";
import { LED_TARGET_WISHES, absorbedCount, energyLevel } from "@/lib/led/energy";
import { LED_STEPS, flagChanges, nextStep, stepFromFlags, type LedFlags, type LedStep } from "@/lib/led/show";
import {
  clearSignatures,
  deleteSignature,
  listSignatures,
  subscribeSignatures,
} from "@/lib/signatures/client";
import type { SignatureRow } from "@/lib/supabase/types";
import {
  downloadPng,
  downloadSignaturesOffline,
  downloadSvg,
  signatureFileName,
  wishBannerSvg,
} from "@/lib/signatures/download";

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString("vi-VN");
}

export function AdminDesk() {
  const [authed, setAuthed] = useState(false);
  const [demo, setDemo] = useState(false);
  const [demoBanner, setDemoBanner] = useState("");
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [rows, setRows] = useState<SignatureRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [flags, setFlags] = useState<LedFlags>({
    key_moment: false,
    wish_wall: false,
    wish_burst: false,
    wish_backup: false,
  });
  const [confirm, setConfirm] = useState<"clear" | "backup" | LedStep | null>(null);
  const [stageBusy, setStageBusy] = useState(false);
  const stageInflightRef = useRef(false);
  const [canDelete, setCanDelete] = useState(false);
  const [actionError, setActionError] = useState("");
  /** Right after a switch, ignore reads that may still carry the old value. */
  const ignorePollRef = useRef(0);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await listSignatures());
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authed) {
      return;
    }
    const stops = EVENT_FLAGS.map((flag: EventFlag) =>
      subscribeKeyMoment((active) => {
        if (stageInflightRef.current || ignorePollRef.current) {
          return;
        }
        setFlags((prev) => (prev[flag] === active ? prev : { ...prev, [flag]: active }));
      }, flag),
    );
    return () => stops.forEach((stop) => stop());
  }, [authed]);

  // Live wish list, so the energy gauge matches the LED.
  useEffect(() => {
    if (!authed) {
      return;
    }
    return subscribeSignatures(
      (row) => setRows((prev) => (prev.some((r) => r.id === row.id) ? prev : [...prev, row])),
      (id) => setRows((prev) => prev.filter((r) => r.id !== id)),
      {
        onReconnect: () => {
          void listSignatures()
            .then((next) =>
              setRows((prev) =>
                prev.length === next.length && prev.every((r, i) => r.id === next[i].id) ? prev : next,
              ),
            )
            .catch(() => {
              // Keep the current list; the next event or reconnect retries.
            });
        },
      },
    );
  }, [authed]);

  useEffect(() => {
    void fetch("/api/admin/session")
      .then((res) => res.json())
      .then((data: {
        ok?: boolean;
        demo?: boolean;
        demoBanner?: string | null;
        canDelete?: boolean;
      }) => {
        setAuthed(Boolean(data.ok));
        setDemo(Boolean(data.demo));
        setDemoBanner(data.demoBanner || event.adminDemoBanner);
        setCanDelete(data.canDelete === true);
        if (data.ok) {
          void refresh();
        } else {
          setLoading(false);
        }
      })
      .catch(() => setLoading(false));
  }, [refresh]);

  async function login() {
    setPinError("");
    const res = await fetch("/api/admin/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      canDelete?: boolean;
    };
    if (!res.ok) {
      setPinError(data.error || event.adminPinError);
      return;
    }
    setCanDelete(data.canDelete === true);
    setAuthed(true);
    void refresh();
  }

  async function remove(id: string) {
    setBusyId(id);
    setActionError("");
    try {
      await deleteSignature(id);
      setRows((prev) => prev.filter((row) => row.id !== id));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : event.adminActionError);
    } finally {
      setBusyId("");
    }
  }

  async function writeFlags(changes: [EventFlag, boolean][]) {
    if (stageInflightRef.current) {
      return;
    }
    stageInflightRef.current = true;
    setStageBusy(true);
    setActionError("");
    try {
      for (const [flag, active] of changes) {
        await setKeyMoment(active, flag);
        setFlags((prev) => ({ ...prev, [flag]: active }));
      }
      window.clearTimeout(ignorePollRef.current);
      ignorePollRef.current = window.setTimeout(() => {
        ignorePollRef.current = 0;
      }, 2500);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : event.adminActionError);
    } finally {
      stageInflightRef.current = false;
      setStageBusy(false);
    }
  }

  async function clearAll() {
    setBusyId("all");
    setActionError("");
    try {
      await clearSignatures();
      setRows([]);
      if (flags.wish_backup) {
        await writeFlags([["wish_backup", false]]);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : event.adminActionError);
    } finally {
      setBusyId("");
    }
  }

  if (!authed) {
    if (loading) {
      return (
        <FestiveBackdrop className="min-h-dvh">
          <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-6">
            <p className="text-sm text-cream/55">Đang tải…</p>
          </main>
        </FestiveBackdrop>
      );
    }
    return (
      <FestiveBackdrop className="min-h-dvh">
        <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-6">
          <Link href="/" className="text-xs text-cream/45">
            ← {event.hubTitle}
          </Link>
          <h1 className="font-display mt-6 text-2xl font-semibold text-[#f4e4b0] italic">
            {event.adminTitle}
          </h1>
          <label className="mt-6 text-sm text-cream/70">
            {event.adminPinLabel}
            <input
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  void login();
                }
              }}
              className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-white/5 px-4 text-cream outline-none focus:border-gold/50"
            />
          </label>
          {pinError ? (
            <p className="mt-3 text-sm text-red-300" role="alert">
              {pinError}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => void login()}
            className="mt-5 h-12 rounded-full bg-gold text-sm font-semibold text-[#1a1408]"
          >
            {event.adminPinAction}
          </button>
        </main>
      </FestiveBackdrop>
    );
  }

  // The LED tops itself up with backup wishes, and unleashes by itself once full.
  const backup = flags.wish_backup ? Math.max(0, LED_TARGET_WISHES - rows.length) : 0;
  const missing = Math.max(0, LED_TARGET_WISHES - rows.length);
  const energy = energyLevel(absorbedCount(rows.length + backup));
  const flagStep = stepFromFlags(flags);
  const step = flagStep === "energy" && energy >= 1 ? "full" : flagStep;
  const upNext = nextStep(step);

  return (
    <FestiveBackdrop className="min-h-dvh">
      <main className="mx-auto min-h-dvh w-full max-w-3xl px-5 py-8">
        {demo ? (
          <p
            role="status"
            data-demo-banner=""
            className="mb-5 rounded-xl border-2 border-[#e8c872] bg-[#c41e3a] px-4 py-3 text-sm font-semibold tracking-wide text-[#faf4e6] shadow-[0_0_0_3px_rgba(232,200,114,0.28)]"
          >
            {demoBanner || event.adminDemoBanner}
          </p>
        ) : null}
        <div className="flex items-start justify-between gap-4">
          <div>
            <Link href="/" className="text-xs text-cream/45">
              ← {event.hubTitle}
            </Link>
            <h1 className="font-display mt-3 text-2xl font-semibold text-[#f4e4b0] italic">
              {event.adminTitle}
            </h1>
            <p className="mt-1 text-sm text-cream/55">
              {event.adminCount}: {rows.length}
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => void downloadSignaturesOffline(rows)}
              disabled={rows.length === 0}
              className="h-10 rounded-full bg-gold px-4 text-sm font-medium text-[#1a1408] disabled:opacity-40"
            >
              {event.adminDownloadAll}
            </button>
            <button
              type="button"
              onClick={() => setConfirm("clear")}
              disabled={busyId === "all" || rows.length === 0 || !canDelete}
              className="h-10 rounded-full border border-white/15 px-4 text-sm text-cream/80 disabled:opacity-40"
            >
              {event.adminClear}
            </button>
          </div>
        </div>

        {!canDelete ? (
          <p className="mt-5 rounded-xl border border-gold/30 bg-black/20 px-4 py-3 text-sm text-cream/75">
            {event.adminNeedServiceRole}
          </p>
        ) : null}
        {actionError ? (
          <p className="mt-4 text-sm text-red-300" role="alert">
            {actionError}
          </p>
        ) : null}

        <section className="festive-frame mt-6 rounded-2xl border border-gold/35 bg-white/5 px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium tracking-[0.22em] text-gold uppercase">
                {event.adminStageTitle}
              </p>
              <p className="mt-1 text-sm text-cream/70" data-led-step={step}>
                {event.adminStageNow}: {event.adminSteps[step].name}
              </p>
            </div>
            {upNext ? (
              <button
                type="button"
                data-led-next={upNext}
                onClick={() => setConfirm(upNext)}
                disabled={stageBusy}
                className="h-11 rounded-full bg-gold px-5 text-sm font-semibold text-[#1a1408] disabled:opacity-40"
              >
                {event.adminSteps[upNext].action}
              </button>
            ) : null}
          </div>

          <ol className="mt-4 grid gap-2 sm:grid-cols-4">
            {LED_STEPS.map((id, i) => (
              <li key={id}>
                <button
                  type="button"
                  data-led-goto={id}
                  aria-current={id === step ? "step" : undefined}
                  onClick={() => setConfirm(id)}
                  disabled={stageBusy || id === step || id === flagStep}
                  className={`flex h-full w-full flex-col rounded-xl border px-3 py-3 text-left ${
                    id === step
                      ? "border-gold bg-gold/20"
                      : "border-white/15 bg-black/10 hover:border-gold/50"
                  }`}
                >
                  <span className="text-sm font-semibold text-[#f4e4b0]">
                    {i + 1}. {event.adminSteps[id].name}
                  </span>
                  <span className="mt-1 text-xs text-cream/70">{event.adminSteps[id].hint}</span>
                </button>
              </li>
            ))}
          </ol>

          <div className="mt-4">
            <div className="flex justify-between text-sm text-cream/70">
              <span>{event.adminEnergy}</span>
              <span data-energy-percent className="tabular-nums">
                {Math.floor(energy * 100)}% ({rows.length}
                {backup > 0 ? ` + ${backup} ${event.adminBackupOn}` : ""}/{LED_TARGET_WISHES})
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/40">
              <div className="h-full rounded-full bg-gold" style={{ width: `${energy * 100}%` }} />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-gold">
                {flagStep === "energy" && energy >= 1 ? event.adminEnergyFull : ""}
              </p>
              {flags.wish_backup || (flagStep === "energy" && missing > 0) ? (
                <button
                  type="button"
                  data-led-backup
                  onClick={() => setConfirm("backup")}
                  disabled={stageBusy}
                  className="h-10 rounded-full border border-gold/60 px-4 text-sm text-[#f4e4b0] disabled:opacity-40"
                >
                  {flags.wish_backup ? event.adminBackupOff : event.adminBackup}
                </button>
              ) : null}
            </div>
          </div>
        </section>

        <div className="mt-5 flex flex-wrap gap-2 text-sm">
          <Link className="rounded-full bg-gold px-4 py-2 font-medium text-[#1a1408]" href="/wall">
            {event.adminOpenLed}
          </Link>
          <Link className="rounded-full border border-white/15 px-4 py-2 text-cream/80" href="/sign">
            {event.adminOpenSign}
          </Link>
          <Link className="rounded-full border border-white/15 px-4 py-2 text-cream/80" href="/qr">
            {event.adminOpenQr}
          </Link>
        </div>

        {loading ? (
          <p className="mt-10 text-sm text-cream/45">Đang tải…</p>
        ) : rows.length === 0 ? (
          <p className="mt-10 text-sm text-cream/45">{event.adminEmpty}</p>
        ) : (
          <ul className="mt-8 space-y-3">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/5 p-3"
              >
                <div className="h-16 w-28 shrink-0">
                  <WishBanner message={row.message} />
                </div>
                <p className="min-w-0 flex-1 text-sm text-cream/70">
                  {row.message}
                  <span className="mt-1 block text-xs text-cream/40">
                    {formatTime(row.created_at)}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() =>
                    downloadSvg(
                      wishBannerSvg(row.message),
                      signatureFileName(row.id, row.created_at, "svg"),
                    )
                  }
                  className="text-sm text-gold/90"
                >
                  {event.adminDownload}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void downloadPng(
                      wishBannerSvg(row.message),
                      signatureFileName(row.id, row.created_at, "png"),
                    )
                  }
                  className="text-sm text-gold/90"
                >
                  {event.adminDownloadPng}
                </button>
                <button
                  type="button"
                  onClick={() => void remove(row.id)}
                  disabled={busyId === row.id || !canDelete}
                  className="text-sm text-red-300 disabled:opacity-40"
                >
                  {event.adminDelete}
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      {LED_STEPS.map((id) => (
        <ConfirmDialog
          key={id}
          open={confirm === id}
          title={event.adminStageTitle}
          body={event.adminSteps[id].confirm}
          confirmLabel={event.adminConfirm}
          cancelLabel={event.adminCancel}
          initialFocus={id === upNext ? undefined : "cancel"}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            void writeFlags(flagChanges(flags, id));
          }}
        />
      ))}
      <ConfirmDialog
        open={confirm === "backup"}
        title={event.adminStageTitle}
        body={flags.wish_backup ? event.adminBackupOffConfirm : `${event.adminBackupConfirm} ${missing}.`}
        confirmLabel={event.adminConfirm}
        cancelLabel={event.adminCancel}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void writeFlags([["wish_backup", !flags.wish_backup]]);
        }}
      />
      <ConfirmDialog
        open={confirm === "clear"}
        title={event.adminClear}
        body={event.adminClearConfirm}
        confirmLabel={event.adminClear}
        cancelLabel={event.adminCancel}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void clearAll();
        }}
      />
    </FestiveBackdrop>
  );
}
