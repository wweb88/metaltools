"use client";

import type React from "react";
import { Snowflake, Sunrise, ArrowRight } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  getMapImagePath,
  MAP_CATALOG,
  MODE_CATALOG,
  VARIANT_META,
  type GameModeId,
  type MapId,
  type MapVariant,
} from "@/lib/rotation-catalog";
import { formatCountdown, formatLocalTimeShort } from "@/lib/rotation";

interface ActiveRotationHeroProps {
  currentMode: GameModeId;
  currentMap: MapId;
  currentVariant: MapVariant;
  nextMode: GameModeId;
  nextMap: MapId;
  nextVariant: MapVariant;
  secondsRemaining: number;
  progressPercent: number;
  slotStartUnix: number;
  slotEndUnix: number;
}

type AccentStyle = React.CSSProperties & {
  "--mode-accent": string;
};

function WeatherPill({
  variant,
  language,
}: {
  variant: MapVariant;
  language: "es" | "en";
}) {
  const meta = VARIANT_META[variant];
  if (!meta.showBadge) return null;

  const label = language === "es" ? meta.labelEs : meta.labelEn;
  const Icon = variant === "snow" ? Snowflake : Sunrise;
  const pillStyle =
    variant === "snow"
      ? "bg-sky-400/15 border-sky-300/40 text-sky-200"
      : "bg-amber-400/15 border-amber-300/40 text-amber-200";

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[13px] font-bold uppercase tracking-wider backdrop-blur-sm ${pillStyle}`}
    >
      <Icon className="w-3 h-3" />
      <span>{label}</span>
    </span>
  );
}

export function ActiveRotationHero({
  currentMode,
  currentMap,
  currentVariant,
  nextMode,
  nextMap,
  nextVariant,
  secondsRemaining,
  progressPercent,
  slotStartUnix,
  slotEndUnix,
}: ActiveRotationHeroProps) {
  const { language, t } = useLanguage();

  const modeMeta = MODE_CATALOG[currentMode];
  const nextModeMeta = MODE_CATALOG[nextMode];
  const mapMeta = MAP_CATALOG[currentMap];
  const nextMapMeta = MAP_CATALOG[nextMap];

  const modeTitle = language === "es" ? modeMeta.nameEs : modeMeta.nameEn;
  const modeSubtitle = language === "es" ? modeMeta.nameEn : modeMeta.nameEs;
  const modeRules = language === "es" ? modeMeta.rulesEs : modeMeta.rulesEn;
  const modeBadge = language === "es" ? modeMeta.badgeEs : modeMeta.badgeEn;

  const nextModePrimary = language === "es" ? nextModeMeta.nameEs : nextModeMeta.nameEn;
  const nextModeSecondary = language === "es" ? nextModeMeta.nameEn : nextModeMeta.nameEs;

  const currentMapName = language === "es" ? mapMeta.nameEs : mapMeta.nameEn;
  const nextMapName = language === "es" ? nextMapMeta.nameEs : nextMapMeta.nameEn;

  const currentMapImg = getMapImagePath(currentMap, currentVariant);
  const nextMapImg = getMapImagePath(nextMap, nextVariant);

  const clampedProgress = Math.min(100, Math.max(0, progressPercent));

  const cardStyle: AccentStyle = {
    "--mode-accent": modeMeta.accent,
    borderLeftWidth: "6px",
    borderLeftColor: modeMeta.accent,
  };

  return (
    <section
      style={cardStyle}
      className="relative overflow-hidden rounded-2xl bg-[#141e29] border border-[#22303f] shadow-[0_20px_50px_rgba(0,0,0,0.55)]"
    >
      {/* Background current map artwork + left-to-right tactical scrim */}
      <div
        className="absolute inset-0 bg-cover bg-center transition-all duration-700"
        style={{
          backgroundImage: `url('${currentMapImg}'), ${mapMeta.fallbackGradient}`,
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(95deg, rgba(11,16,22,0.84) 0%, rgba(17,26,36,0.50) 48%, rgba(20,30,41,0.15) 100%)",
        }}
      />
      {/* Subtle radial glow tinted by active mode */}
      <div
        className="absolute -top-24 -left-24 w-80 h-80 rounded-full blur-[110px] opacity-25 pointer-events-none"
        style={{ backgroundColor: modeMeta.accent }}
      />

      <div className="relative z-10 p-5 sm:p-6 space-y-5">
        {/* Top Row: Mode icon + title + solid badge */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className="relative w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-xl bg-[#0b1016]/85 border border-white/15 p-2 flex items-center justify-center"
              style={{
                boxShadow: `0 0 22px ${modeMeta.accent}45`,
              }}
            >
              <img
                src={modeMeta.icon}
                alt={modeTitle}
                className="w-full h-full object-contain drop-shadow-[0_0_8px_rgba(255,255,255,0.35)]"
              />
            </div>

            <div className="min-w-0">
              <h2 className="text-2xl sm:text-[26px] font-black uppercase tracking-[0.08em] text-white leading-tight truncate">
                {modeTitle}
              </h2>
              <p className="text-sm sm:text-base font-semibold uppercase tracking-[0.14em] text-slate-400">
                {modeSubtitle}
              </p>
            </div>
          </div>

          <span
            className="shrink-0 px-3 py-1.5 rounded-lg text-sm sm:text-base font-black uppercase tracking-[0.18em] text-[#0b1016] shadow-lg"
            style={{
              backgroundColor: modeMeta.accent,
              boxShadow: `0 0 18px ${modeMeta.accent}55`,
            }}
          >
            {modeBadge}
          </span>
        </div>

        {/* Mode Rules */}
        <p className="text-base text-slate-300 leading-relaxed max-w-2xl">
          {modeRules}
        </p>

        {/* Side-by-side Map Chips (stacked below 560px) */}
        <div className="grid grid-cols-1 min-[560px]:grid-cols-2 gap-3">
          {/* Current Map Chip */}
          <div
            className="relative overflow-hidden rounded-xl border bg-[#0b1016]/80 min-h-[116px] sm:min-h-[128px] flex flex-col justify-between p-4"
            style={{
              borderColor: `${modeMeta.accent}88`,
              boxShadow: `inset 0 0 24px ${modeMeta.accent}18`,
            }}
          >
            <div
              className="absolute inset-0 bg-cover bg-center"
              style={{
                backgroundImage: `url('${currentMapImg}'), ${mapMeta.fallbackGradient}`,
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(11,16,22,0.55) 0%, rgba(11,16,22,0.14) 48%, rgba(11,16,22,0.75) 100%)",
              }}
            />
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span
                className="text-xs font-black uppercase tracking-[0.2em]"
                style={{ color: modeMeta.accent }}
              >
                {t.rotationPage.currentMapLabel}
              </span>
              <WeatherPill variant={currentVariant} language={language} />
            </div>
            <div className="relative z-10 mt-2">
              <p className="text-lg sm:text-xl font-black uppercase tracking-[0.08em] text-white truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                {currentMapName}
              </p>
            </div>
          </div>

          {/* Next Map Chip */}
          <div className="hud-next-pulse relative overflow-hidden rounded-xl border border-dashed border-white/25 bg-[#0b1016]/80 min-h-[116px] sm:min-h-[128px] flex flex-col justify-between p-4">
            <div
              className="absolute inset-0 bg-cover bg-center"
              style={{
                backgroundImage: `url('${nextMapImg}'), ${nextMapMeta.fallbackGradient}`,
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(11,16,22,0.58) 0%, rgba(11,16,22,0.18) 48%, rgba(11,16,22,0.78) 100%)",
              }}
            />
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-[0.2em] text-[#ff733b]">
                {t.rotationPage.nextMapLabel}
              </span>
              <WeatherPill variant={nextVariant} language={language} />
            </div>
            <div className="relative z-10 mt-2 flex items-center justify-between gap-2">
              <p className="text-lg sm:text-xl font-black uppercase tracking-[0.08em] text-slate-100 truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                {nextMapName}
              </p>
              <ArrowRight className="w-4 h-4 shrink-0 text-[#ff733b]/80" />
            </div>
          </div>
        </div>

        {/* Countdown Row */}
        <div className="pt-1 flex flex-col min-[560px]:flex-row min-[560px]:items-end justify-between gap-4 border-t border-white/10">
          <div>
            <span className="block text-[13px] font-black uppercase tracking-[0.2em] text-slate-400">
              {t.rotationPage.changesIn}
            </span>
            <div className="font-mono tabular-nums text-[38px] sm:text-[50px] font-black tracking-wider text-[#ff733b] drop-shadow-[0_0_16px_rgba(255,115,59,0.45)] leading-none mt-1">
              {formatCountdown(secondsRemaining)}
            </div>
          </div>

          <div className="min-[560px]:text-right">
            <span className="block text-[13px] font-black uppercase tracking-[0.2em] text-slate-400">
              {t.rotationPage.nextMode}
            </span>
            <div className="mt-1 flex items-center min-[560px]:justify-end gap-2">
              <img
                src={nextModeMeta.icon}
                alt={nextModePrimary}
                className="w-5 h-5 object-contain shrink-0"
              />
              <span className="text-lg sm:text-xl font-extrabold uppercase tracking-wider text-white">
                {nextModePrimary}
              </span>
            </div>
            <p className="text-sm font-mono text-slate-400 mt-0.5">
              {formatLocalTimeShort(slotEndUnix)} · {nextModeSecondary}
            </p>
          </div>
        </div>

        {/* 30-Minute Progress Bar */}
        <div className="space-y-1.5">
          <div className="relative h-2.5 w-full rounded-full bg-[#0b1016] border border-[#22303f] overflow-hidden">
            <div
              className="relative h-full rounded-full transition-[width] duration-500 ease-linear overflow-hidden"
              style={{
                width: `${clampedProgress}%`,
                backgroundColor: modeMeta.accent,
                boxShadow: `0 0 12px ${modeMeta.accent}90`,
              }}
            >
              <div className="hud-progress-sheen absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
            </div>
          </div>

          <div className="flex items-center justify-between text-[13px] font-mono tabular-nums text-slate-400">
            <span>{formatLocalTimeShort(slotStartUnix)}</span>
            <span>{formatLocalTimeShort(slotEndUnix)}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
