"use client";

import { useState } from "react";
import { ChevronDown, Trophy } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  getMapImagePath,
  MAP_CATALOG,
  MODE_CATALOG,
  MODE_ORDER,
  type RankedMapPools,
} from "@/lib/rotation-catalog";

interface RankedPoolsPanelProps {
  pools: RankedMapPools;
}

export function RankedPoolsPanel({ pools }: RankedPoolsPanelProps) {
  const { language, t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <section className="rounded-2xl bg-[#141e29]/85 backdrop-blur-md border border-[#22303f] overflow-hidden shadow-[0_12px_35px_rgba(0,0,0,0.4)]">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="w-full px-4 sm:px-5 py-3.5 bg-[#0b1016]/60 hover:bg-[#0b1016]/80 transition-colors flex items-center justify-between gap-3 cursor-pointer text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-black uppercase tracking-[0.2em] text-white truncate">
              {t.rotationPage.rankedTitle}
            </h3>
            <p className="text-[13px] font-mono text-slate-400 truncate">
              {t.rotationPage.rankedSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-amber-400/10 border border-amber-400/30 text-amber-300 text-xs font-bold uppercase tracking-wider">
            {t.rotationPage.rankedNoTimerBadge}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      {isOpen && (
        <div className="p-4 sm:p-5 border-t border-[#22303f] grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {MODE_ORDER.map((modeId) => {
            const modeMeta = MODE_CATALOG[modeId];
            const mapIds = pools[modeId] || [];
            const modeName =
              language === "es" ? modeMeta.nameEs : modeMeta.nameEn;
            const badge =
              language === "es" ? modeMeta.badgeEs : modeMeta.badgeEn;

            return (
              <div
                key={modeId}
                className="rounded-xl bg-[#0b1016]/80 border border-[#22303f] p-3.5 space-y-3"
                style={{ borderTop: `3px solid ${modeMeta.accent}` }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={modeMeta.icon}
                      alt={modeName}
                      className="w-5 h-5 object-contain shrink-0"
                    />
                    <span className="text-sm font-extrabold uppercase tracking-wider text-white truncate">
                      {modeName}
                    </span>
                  </div>
                  <span
                    className="px-1.5 py-0.5 rounded text-xs font-black uppercase text-[#0b1016] shrink-0"
                    style={{ backgroundColor: modeMeta.accent }}
                  >
                    {badge}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {mapIds.map((mapId) => {
                    const mapMeta = MAP_CATALOG[mapId];
                    const mapName =
                      language === "es" ? mapMeta.nameEs : mapMeta.nameEn;
                    const img = getMapImagePath(mapId, "day");
                    return (
                      <div
                        key={mapId}
                        className="relative overflow-hidden rounded-lg border border-white/10 px-3.5 py-3.5 min-h-[56px] flex items-center justify-between"
                      >
                        <div
                          className="absolute inset-0 bg-cover bg-center"
                          style={{
                            backgroundImage: `url('${img}'), ${mapMeta.fallbackGradient}`,
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-[#0b1016]/75 via-[#0b1016]/25 to-[#0b1016]/15" />
                        <span className="relative z-10 text-sm font-bold uppercase tracking-wider text-slate-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                          {mapName}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
