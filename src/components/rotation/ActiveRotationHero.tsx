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
    borderLeftWidth: "4px",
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
            "linear-gradient(95deg, rgba(11,16,22,0.88) 0%, rgba(17,26,36,0.62) 52%, rgba(14,22,32,0.52) 100%)",
        }}
      />
      {/* Subtle radial glow tinted by active mode */}
      <div
        className="absolute -top-20 -left-20 w-64 h-64 rounded-full blur-[95px] opacity-25 pointer-events-none"
        style={{ backgroundColor: modeMeta.accent }}
      />

      <div className="relative z-10 p-3.5 sm:p-4 space-y-3">
        {/* Top Row: Mode icon + title + solid badge */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="relative w-10 h-10 sm:w-11 sm:h-11 shrink-0 rounded-xl bg-[#0b1016]/85 border border-white/15 p-1.5 flex items-center justify-center"
              style={{
                boxShadow: `0 0 18px ${modeMeta.accent}45`,
              }}
            >
              <img
                src={modeMeta.icon}
                alt={modeTitle}
                className="w-full h-full object-contain drop-shadow-[0_0_8px_rgba(255,255,255,0.35)]"
              />
            </div>

            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black uppercase tracking-[0.08em] text-white leading-tight truncate">
                {modeTitle}
              </h2>
              <p className="text-xs sm:text-[13px] font-semibold uppercase tracking-[0.14em] text-slate-300/90">
                {modeSubtitle}
              </p>
            </div>
          </div>

          <span
            className="shrink-0 px-2.5 py-1 rounded-lg text-xs sm:text-sm font-black uppercase tracking-[0.18em] text-[#0b1016] shadow-lg"
            style={{
              backgroundColor: modeMeta.accent,
              boxShadow: `0 0 16px ${modeMeta.accent}55`,
            }}
          >
            {modeBadge}
          </span>
        </div>

        {/* Mode Rules */}
        <p className="text-sm text-slate-200/90 leading-snug max-w-2xl drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
          {modeRules}
        </p>

        {/* Side-by-side Map Chips (stacked below 560px) */}
        <div className="grid grid-cols-1 min-[560px]:grid-cols-2 gap-2.5">
          {/* Current Map Chip */}
          <div
            className="relative overflow-hidden rounded-xl border bg-[#0b1016]/80 min-h-[78px] sm:min-h-[84px] flex flex-col justify-between px-3.5 py-2.5"
            style={{
              borderColor: `${modeMeta.accent}88`,
              boxShadow: `inset 0 0 20px ${modeMeta.accent}18`,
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
                  "linear-gradient(180deg, rgba(11,16,22,0.62) 0%, rgba(11,16,22,0.18) 48%, rgba(11,16,22,0.80) 100%)",
              }}
            />
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span
                className="text-xs font-black uppercase tracking-[0.2em] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
                style={{ color: modeMeta.accent }}
              >
                {t.rotationPage.currentMapLabel}
              </span>
              <WeatherPill variant={currentVariant} language={language} />
            </div>
            <div className="relative z-10 mt-1">
              <p className="text-base sm:text-lg font-black uppercase tracking-[0.08em] text-white truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                {currentMapName}
              </p>
            </div>
          </div>

          {/* Next Map Chip */}
          <div className="hud-next-pulse relative overflow-hidden rounded-xl border border-dashed border-white/25 bg-[#0b1016]/80 min-h-[78px] sm:min-h-[84px] flex flex-col justify-between px-3.5 py-2.5">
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
                  "linear-gradient(180deg, rgba(11,16,22,0.62) 0%, rgba(11,16,22,0.20) 48%, rgba(11,16,22,0.80) 100%)",
              }}
            />
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-[0.2em] text-[#ff733b] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                {t.rotationPage.nextMapLabel}
              </span>
              <WeatherPill variant={nextVariant} language={language} />
            </div>
            <div className="relative z-10 mt-1 flex items-center justify-between gap-2">
              <p className="text-base sm:text-lg font-black uppercase tracking-[0.08em] text-slate-100 truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                {nextMapName}
              </p>
              <ArrowRight className="w-4 h-4 shrink-0 text-[#ff733b]/80" />
            </div>
          </div>
        </div>

        {/* Countdown Row */}
        <div className="pt-2 flex flex-col min-[560px]:flex-row min-[560px]:items-end justify-between gap-3 border-t border-white/10">
          <div>
            <span className="block text-xs font-black uppercase tracking-[0.2em] text-slate-300 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              {t.rotationPage.changesIn}
            </span>
            <div className="font-mono tabular-nums text-[30px] sm:text-[36px] font-black tracking-wider text-[#ff733b] drop-shadow-[0_0_14px_rgba(255,115,59,0.45)] leading-none mt-0.5">
              {formatCountdown(secondsRemaining)}
            </div>
          </div>

          <div className="min-[560px]:text-right">
            <span className="block text-xs font-black uppercase tracking-[0.2em] text-slate-300 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              {t.rotationPage.nextMode}
            </span>
            <div className="mt-0.5 flex items-center min-[560px]:justify-end gap-1.5">
              <img
                src={nextModeMeta.icon}
                alt={nextModePrimary}
                className="w-4 h-4 sm:w-5 sm:h-5 object-contain shrink-0"
              />
              <span className="text-base sm:text-[17px] font-extrabold uppercase tracking-wider text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                {nextModePrimary}
              </span>
            </div>
            <p className="text-xs sm:text-[13px] font-mono text-slate-300/90 mt-0.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              {formatLocalTimeShort(slotEndUnix)} · {nextModeSecondary}
            </p>
          </div>
        </div>

        {/* 30-Minute Progress Bar */}
        <div className="space-y-1">
          <div className="relative h-2 w-full rounded-full bg-[#0b1016] border border-[#22303f] overflow-hidden">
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

          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-200/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            <span>{formatLocalTimeShort(slotStartUnix)}</span>
            <span>{formatLocalTimeShort(slotEndUnix)}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
