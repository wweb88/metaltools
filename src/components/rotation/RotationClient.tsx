"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ExternalLink, Info, Loader2, Radar, Sparkles } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  MODE_CATALOG,
  type EventOverride,
  type RankedMapPools,
  type RotationScheduleData,
} from "@/lib/rotation-catalog";
import {
  computeRotationTiming,
  formatCountdown,
  formatLocalClock,
  formatUtcClock,
  getActiveOverride,
  getUpcomingSlots,
} from "@/lib/rotation";
import {
  fetchEventsOverride,
  fetchRankedMapPools,
  fetchRotationSchedule,
} from "@/lib/rotation-data";
import { ActiveRotationHero } from "./ActiveRotationHero";
import { UpcomingSlotsList } from "./UpcomingSlotsList";
import { MapFinderPanel } from "./MapFinderPanel";
import { RankedPoolsPanel } from "./RankedPoolsPanel";

export function RotationClient() {
  const { language, t } = useLanguage();

  const [schedule, setSchedule] = useState<RotationScheduleData | null>(null);
  const [rankedPools, setRankedPools] = useState<RankedMapPools | null>(null);
  const [overrides, setOverrides] = useState<EventOverride[]>([]);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchRotationSchedule(),
      fetchRankedMapPools(),
      fetchEventsOverride(),
    ])
      .then(([scheduleData, poolsData, overrideData]) => {
        if (!active) return;
        setSchedule(scheduleData);
        setRankedPools(poolsData);
        setOverrides(overrideData);
        setError(false);
      })
      .catch((err) => {
        console.error("Failed to load rotation data:", err);
        if (active) setError(true);
      });

    return () => {
      active = false;
    };
  }, [reloadToken]);

  useEffect(() => {
    const initTimeout = window.setTimeout(() => {
      setNowMs(Date.now());
    }, 0);

    let lastSec = Math.floor(Date.now() / 1000);
    const interval = window.setInterval(() => {
      const currentMs = Date.now();
      const currentSec = Math.floor(currentMs / 1000);
      if (currentSec !== lastSec) {
        lastSec = currentSec;
        setNowMs(currentMs);
      }
    }, 250);

    return () => {
      window.clearTimeout(initTimeout);
      window.clearInterval(interval);
    };
  }, []);

  const timing = useMemo(() => {
    if (!schedule || nowMs === null) return null;
    return computeRotationTiming(nowMs, schedule);
  }, [schedule, nowMs]);

  const upcomingSlots = useMemo(() => {
    if (!schedule || nowMs === null) return [];
    return getUpcomingSlots(schedule, nowMs, 8);
  }, [schedule, nowMs]);

  const activeOverride = useMemo(() => {
    if (nowMs === null) return null;
    return getActiveOverride(overrides, nowMs);
  }, [overrides, nowMs]);

  const currentSlot = upcomingSlots[0] ?? null;
  const nextSlot = upcomingSlots[1] ?? null;

  const activeMode = activeOverride?.mode ?? currentSlot?.event.mode ?? "deathmatch";
  const activeMap = activeOverride?.map ?? currentSlot?.event.map ?? "Canyon";
  const activeVariant =
    activeOverride?.variant ?? currentSlot?.event.variant ?? "day";

  useEffect(() => {
    if (!timing || !currentSlot) return;
    const meta = MODE_CATALOG[activeMode];
    const badge = language === "es" ? meta.badgeEs : meta.badgeEn;
    document.title = `${badge} · ${formatCountdown(timing.secondsRemaining)} — MetalTools`;
    return () => {
      document.title = "Metaltools";
    };
  }, [timing, currentSlot, activeMode, language]);

  if (error) {
    return (
      <div className="w-full max-w-[1600px] mx-auto px-4 md:px-8 py-16 flex flex-col items-center justify-center text-center gap-4">
        <AlertTriangle className="w-10 h-10 text-[#ff733b]" />
        <p className="text-slate-300 font-semibold">{t.rotationPage.loadError}</p>
        <button
          type="button"
          onClick={() => {
            setError(false);
            setReloadToken((prev) => prev + 1);
          }}
          className="px-4 py-2 rounded-xl bg-[var(--color-gaming-accent)] text-black font-black uppercase tracking-wider text-sm cursor-pointer"
        >
          {t.rotationPage.retry}
        </button>
      </div>
    );
  }

  if (!schedule || !rankedPools || nowMs === null || !timing || !currentSlot || !nextSlot) {
    return (
      <div className="min-h-[65vh] flex flex-col items-center justify-center gap-4">
        <Loader2 className="w-10 h-10 text-[var(--color-gaming-accent)] animate-spin" />
        <p className="text-slate-400 font-bold uppercase tracking-widest text-sm">
          {t.loading.title}...
        </p>
      </div>
    );
  }

  const nowDate = new Date(nowMs);
  const overrideTitle =
    activeOverride &&
    (language === "es"
      ? activeOverride.titleEs
      : activeOverride.titleEn || activeOverride.titleEs);
  const overrideDesc =
    activeOverride &&
    (language === "es"
      ? activeOverride.descriptionEs
      : activeOverride.descriptionEn || activeOverride.descriptionEs);
  const overrideBadge =
    activeOverride &&
    (language === "es"
      ? activeOverride.badgeEs || t.rotationPage.specialEventBadge
      : activeOverride.badgeEn || t.rotationPage.specialEventBadge);

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 md:px-8 py-6 md:py-10 space-y-5">
      {/* 1. HUD Header with Dual Live Clocks */}
      <header className="rounded-2xl bg-[#111a24]/90 border border-[#22303f] px-4 sm:px-6 py-4 shadow-[0_12px_35px_rgba(0,0,0,0.45)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[13px] font-black uppercase tracking-[0.22em] text-[var(--color-gaming-accent)]">
            <Radar className="w-3.5 h-3.5 animate-pulse" />
            <span>{t.rotationPage.badge}</span>
          </div>
          <h1 className="text-2xl sm:text-[26px] font-black uppercase tracking-[0.14em] text-white">
            {t.rotationPage.title}
          </h1>
          <p className="text-sm font-mono text-slate-400">
            {t.rotationPage.subtitle}
          </p>
        </div>

        {/* Dual Clocks */}
        <div className="flex items-center gap-2.5 sm:gap-3 self-start sm:self-center">
          <div className="rounded-xl bg-[#0b1016] border border-[#22303f] px-3 py-2 text-right">
            <span className="block text-xs font-black uppercase tracking-[0.18em] text-slate-400">
              {t.rotationPage.utcLabel}
            </span>
            <span className="font-mono tabular-nums text-base sm:text-lg font-bold text-slate-200">
              {formatUtcClock(nowDate)}
            </span>
          </div>
          <div className="rounded-xl bg-[#0b1016] border border-[var(--color-gaming-accent)]/35 px-3 py-2 text-right shadow-[0_0_16px_rgba(0,229,255,0.12)]">
            <span className="block text-xs font-black uppercase tracking-[0.18em] text-[var(--color-gaming-accent)]">
              {t.rotationPage.localLabel}
            </span>
            <span className="font-mono tabular-nums text-base sm:text-lg font-bold text-white">
              {formatLocalClock(nowDate)}
            </span>
          </div>
        </div>
      </header>

      {/* 2. Conditional Special Event Override Banner */}
      {activeOverride && (
        <section className="rounded-2xl bg-[#ffd54f]/10 border border-[#ffd54f]/60 px-4 sm:px-5 py-3.5 shadow-[0_0_24px_rgba(255,213,79,0.18)] flex items-start gap-3 animate-pulse">
          <Sparkles className="w-5 h-5 text-[#ffd54f] shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-[#ffd54f] text-[#0b1016] text-xs font-black uppercase tracking-[0.16em]">
                {overrideBadge}
              </span>
              <h2 className="text-base sm:text-lg font-black uppercase tracking-wider text-[#ffd54f]">
                {overrideTitle}
              </h2>
            </div>
            {overrideDesc && (
              <p className="text-sm sm:text-base text-amber-100/90">
                {overrideDesc}
              </p>
            )}
          </div>
        </section>
      )}

      {/* 3. Active Mode & Map Hero Card */}
      <ActiveRotationHero
        currentMode={activeMode}
        currentMap={activeMap}
        currentVariant={activeVariant}
        nextMode={nextSlot.event.mode}
        nextMap={nextSlot.event.map}
        nextVariant={nextSlot.event.variant}
        secondsRemaining={timing.secondsRemaining}
        progressPercent={timing.progressPercent}
        slotStartUnix={timing.slotStartUnix}
        slotEndUnix={timing.slotEndUnix}
      />

      {/* 4. Upcoming 8 Slots (4 hours) */}
      <UpcomingSlotsList slots={upcomingSlots} />

      {/* 5. Ranked Map Pools (always visible) */}
      <RankedPoolsPanel pools={rankedPools} />

      {/* 6. Quick Map / Mode Finder */}
      <MapFinderPanel schedule={schedule} nowMs={nowMs} />

      {/* 7. Discreet Footer Note */}
      <footer className="rounded-xl bg-[#0b1016]/70 border border-[#22303f]/80 px-4 py-4 text-sm text-slate-400 space-y-3">
        <div className="flex items-start gap-2">
          <Info className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
          <p className="leading-relaxed">{t.rotationPage.disclaimer}</p>
        </div>
        {schedule.isMockData && (
          <p className="pl-6 text-[13px] font-mono text-slate-500">
            {t.rotationPage.mockNotice}
          </p>
        )}
        <div className="pt-3 border-t border-[#22303f]/70 flex flex-col items-center justify-center text-center gap-1.5">
          <p className="text-sm sm:text-base text-slate-200 flex flex-wrap items-center justify-center gap-2">
            <span>{t.rotationPage.creditsPrefix}</span>
            <a
              href="https://ilycons.github.io/metalstorm/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--color-gaming-accent)]/10 border border-[var(--color-gaming-accent)]/40 text-[var(--color-gaming-accent)] font-black uppercase tracking-wider hover:bg-[var(--color-gaming-accent)] hover:text-[#0b1016] shadow-[0_0_14px_rgba(0,229,255,0.18)] transition-all"
            >
              <span>DEUS VULT</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </p>
          <p className="text-xs sm:text-sm text-slate-400">
            {t.rotationPage.creditsNote}
          </p>
        </div>
      </footer>
    </div>
  );
}
