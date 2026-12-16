"use client";

import { useMemo, useState } from "react";
import { Search, Snowflake, Sunrise } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  MAP_CATALOG,
  MAP_ORDER,
  MODE_CATALOG,
  MODE_ORDER,
  VARIANT_META,
  type GameModeId,
  type MapId,
  type RotationScheduleData,
} from "@/lib/rotation-catalog";
import {
  findNextOccurrences,
  formatLocalDayAndTime,
  formatLongCountdown,
} from "@/lib/rotation";

interface MapFinderPanelProps {
  schedule: RotationScheduleData;
  nowMs: number;
}

export function MapFinderPanel({ schedule, nowMs }: MapFinderPanelProps) {
  const { language, t } = useLanguage();
  const [selectedMap, setSelectedMap] = useState<MapId | "ALL">("ALL");
  const [selectedMode, setSelectedMode] = useState<GameModeId | "ALL">("ALL");

  const results = useMemo(() => {
    if (selectedMap === "ALL" && selectedMode === "ALL") {
      return [];
    }
    return findNextOccurrences(
      schedule,
      nowMs,
      { map: selectedMap, mode: selectedMode },
      3
    );
  }, [schedule, nowMs, selectedMap, selectedMode]);

  const hasFilter = selectedMap !== "ALL" || selectedMode !== "ALL";

  return (
    <section className="rounded-2xl bg-[#141e29]/85 backdrop-blur-md border border-[#22303f] overflow-hidden shadow-[0_12px_35px_rgba(0,0,0,0.4)]">
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#22303f] bg-[#0b1016]/60 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Search className="w-4 h-4 text-[var(--color-gaming-accent)] shrink-0" />
          <h3 className="text-sm sm:text-base font-black uppercase tracking-[0.2em] text-white">
            {t.rotationPage.finderTitle}
          </h3>
        </div>
        <span className="text-[13px] font-mono text-slate-400 hidden sm:inline">
          {t.rotationPage.finderSubtitle}
        </span>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1.5">
            <span className="text-[13px] font-bold uppercase tracking-[0.16em] text-slate-400">
              {t.rotationPage.mapLabel}
            </span>
            <select
              value={selectedMap}
              onChange={(e) => setSelectedMap(e.target.value as MapId | "ALL")}
              className="w-full rounded-xl bg-[#0b1016] border border-[#22303f] px-3 py-2 text-base font-semibold text-white focus:outline-none focus:border-[var(--color-gaming-accent)] transition-colors"
            >
              <option value="ALL">{t.rotationPage.allMaps}</option>
              {MAP_ORDER.map((mapId) => {
                const m = MAP_CATALOG[mapId];
                return (
                  <option key={mapId} value={mapId}>
                    {language === "es" ? `${m.nameEs} (${m.nameEn})` : m.nameEn}
                  </option>
                );
              })}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-[13px] font-bold uppercase tracking-[0.16em] text-slate-400">
              {t.rotationPage.modeLabel}
            </span>
            <select
              value={selectedMode}
              onChange={(e) => setSelectedMode(e.target.value as GameModeId | "ALL")}
              className="w-full rounded-xl bg-[#0b1016] border border-[#22303f] px-3 py-2 text-base font-semibold text-white focus:outline-none focus:border-[var(--color-gaming-accent)] transition-colors"
            >
              <option value="ALL">{t.rotationPage.allModes}</option>
              {MODE_ORDER.map((modeId) => {
                const mode = MODE_CATALOG[modeId];
                return (
                  <option key={modeId} value={modeId}>
                    {language === "es"
                      ? `${mode.badgeEs} — ${mode.nameEs}`
                      : `${mode.badgeEn} — ${mode.nameEn}`}
                  </option>
                );
              })}
            </select>
          </label>
        </div>

        {hasFilter && (
          <div className="space-y-2">
            {results.length === 0 ? (
              <p className="text-sm text-slate-400 font-mono py-2">
                {t.rotationPage.noResults}
              </p>
            ) : (
              results.map((item) => {
                const modeMeta = MODE_CATALOG[item.slot.event.mode];
                const mapMeta = MAP_CATALOG[item.slot.event.map];
                const variantMeta = VARIANT_META[item.slot.event.variant];
                const modeName =
                  language === "es" ? modeMeta.nameEs : modeMeta.nameEn;
                const mapName =
                  language === "es" ? mapMeta.nameEs : mapMeta.nameEn;
                const variantName =
                  language === "es" ? variantMeta.labelEs : variantMeta.labelEn;

                return (
                  <div
                    key={item.slot.slotIndex}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0b1016]/85 border border-[#22303f] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={modeMeta.icon}
                        alt={modeName}
                        className="w-5 h-5 object-contain shrink-0"
                      />
                      <span
                        className="text-sm font-black uppercase tracking-wider shrink-0"
                        style={{ color: modeMeta.accent }}
                      >
                        {language === "es" ? modeMeta.badgeEs : modeMeta.badgeEn}
                      </span>
                      <span className="text-base font-bold text-white truncate">
                        {mapName}
                      </span>
                      {variantMeta.showBadge && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold uppercase text-slate-300 bg-white/5 border border-white/10 px-1.5 py-0.5 rounded">
                          {item.slot.event.variant === "snow" ? (
                            <Snowflake className="w-2.5 h-2.5 text-sky-300" />
                          ) : (
                            <Sunrise className="w-2.5 h-2.5 text-amber-300" />
                          )}
                          {variantName}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 font-mono text-sm tabular-nums">
                      <span className="text-slate-300">
                        {formatLocalDayAndTime(
                          item.slot.startUnix,
                          language,
                          nowMs
                        )}
                      </span>
                      {item.isCurrent ? (
                        <span
                          className="px-2 py-0.5 rounded font-black uppercase text-xs text-[#0b1016]"
                          style={{ backgroundColor: modeMeta.accent }}
                        >
                          {t.rotationPage.activeNow}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-[#ff733b]/15 border border-[#ff733b]/40 text-[#ff733b] font-bold">
                          {t.rotationPage.startsIn}{" "}
                          {formatLongCountdown(item.secondsUntilStart, language)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </section>
  );
}
