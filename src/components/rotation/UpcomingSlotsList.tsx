"use client";

import { Snowflake, Sunrise, Clock } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  getMapImagePath,
  MAP_CATALOG,
  MODE_CATALOG,
  VARIANT_META,
} from "@/lib/rotation-catalog";
import {
  formatLocalTimeShort,
  formatUtcTimeShort,
  type ResolvedSlot,
} from "@/lib/rotation";

interface UpcomingSlotsListProps {
  slots: ResolvedSlot[];
}

export function UpcomingSlotsList({ slots }: UpcomingSlotsListProps) {
  const { language, t } = useLanguage();

  return (
    <section className="rounded-2xl bg-[#141e29]/85 backdrop-blur-md border border-[#22303f] overflow-hidden shadow-[0_12px_35px_rgba(0,0,0,0.45)]">
      {/* Header */}
      <div className="px-4 sm:px-5 py-2.5 border-b border-[#22303f] bg-[#0b1016]/60 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[var(--color-gaming-accent)] shrink-0" />
          <h3 className="text-sm sm:text-base font-black uppercase tracking-[0.2em] text-white">
            {t.rotationPage.upcomingTitle}
          </h3>
        </div>
        <span className="text-[13px] font-mono text-slate-400 hidden sm:inline">
          {t.rotationPage.upcomingSubtitle}
        </span>
      </div>

      {/* Slots */}
      <div className="divide-y divide-[#22303f]/80">
        {slots.map((slot) => {
          const modeMeta = MODE_CATALOG[slot.event.mode];
          const mapMeta = MAP_CATALOG[slot.event.map];
          const variantMeta = VARIANT_META[slot.event.variant];

          const modeName = language === "es" ? modeMeta.nameEs : modeMeta.nameEn;
          const mapName = language === "es" ? mapMeta.nameEs : mapMeta.nameEn;
          const variantName =
            language === "es" ? variantMeta.labelEs : variantMeta.labelEn;
          const mapImg = getMapImagePath(slot.event.map, slot.event.variant);

          const localRange = `${formatLocalTimeShort(slot.startUnix)} – ${formatLocalTimeShort(slot.endUnix)}`;
          const utcRange = `${formatUtcTimeShort(slot.startUnix)} – ${formatUtcTimeShort(slot.endUnix)} UTC`;
          const tooltip = `${modeMeta.nameEs} (${modeMeta.nameEn}) • ${mapMeta.nameEs} (${mapMeta.nameEn})${variantMeta.showBadge ? ` [${variantName}]` : ""} • ${localRange} (${utcRange})`;

          return (
            <div
              key={slot.slotIndex}
              title={tooltip}
              style={
                slot.isCurrent
                  ? {
                      backgroundColor: `${modeMeta.accent}18`,
                      borderLeft: `4px solid ${modeMeta.accent}`,
                    }
                  : undefined
              }
              className={`group relative overflow-hidden px-3.5 sm:px-4 py-2.5 sm:py-3 min-h-[50px] sm:min-h-[54px] flex items-center transition-colors duration-200 ${
                slot.isCurrent ? "" : "hover:bg-white/[0.04] border-l-4 border-transparent"
              }`}
            >
              {/* Map artwork background */}
              <div
                className="absolute inset-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-[1.02] pointer-events-none"
                style={{
                  backgroundImage: `url('${mapImg}'), ${mapMeta.fallbackGradient}`,
                }}
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    "linear-gradient(90deg, rgba(11,16,22,0.82) 0%, rgba(11,16,22,0.42) 38%, rgba(11,16,22,0.16) 70%, rgba(11,16,22,0.62) 100%)",
                }}
              />

              <div className="relative z-10 w-full flex items-center justify-between gap-2 sm:gap-4">
                {/* Left: Time range + Mode */}
                <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                  <span
                    className={`font-mono tabular-nums text-sm sm:text-base font-bold shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] ${
                      slot.isCurrent ? "text-white" : "text-slate-300"
                    }`}
                  >
                    {localRange}
                  </span>

                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-[#0b1016]/80 border border-white/10 p-1 shrink-0 flex items-center justify-center">
                    <img
                      src={modeMeta.icon}
                      alt={modeName}
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-sm sm:text-base font-extrabold uppercase tracking-wide truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
                        style={{
                          color: slot.isCurrent ? modeMeta.accent : "#f1f5f9",
                        }}
                      >
                        {modeName}
                      </span>
                      {slot.isCurrent && (
                        <span
                          className="px-1.5 py-0.5 rounded text-xs font-black uppercase tracking-widest text-[#0b1016] shrink-0"
                          style={{ backgroundColor: modeMeta.accent }}
                        >
                          {t.rotationPage.nowBadge}
                        </span>
                      )}
                    </div>
                    {/* Map name stacked under mode on very narrow (<560px) screens */}
                    <div className="flex items-center gap-1.5 min-[560px]:hidden mt-0.5">
                      <span className="text-sm font-semibold text-slate-300 truncate">
                        {mapName}
                      </span>
                      {variantMeta.showBadge && (
                        <span
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-xs font-bold uppercase ${
                            slot.event.variant === "snow"
                              ? "bg-sky-400/20 text-sky-200"
                              : "bg-amber-400/20 text-amber-200"
                          }`}
                        >
                          {slot.event.variant === "snow" ? (
                            <Snowflake className="w-2.5 h-2.5" />
                          ) : (
                            <Sunrise className="w-2.5 h-2.5" />
                          )}
                          {variantName}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Map name + variant badge (hidden below 560px because stacked on left) */}
                <div className="hidden min-[560px]:flex items-center gap-2 shrink-0 text-right">
                  {variantMeta.showBadge && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-bold uppercase tracking-wider ${
                        slot.event.variant === "snow"
                          ? "bg-sky-400/15 border-sky-300/35 text-sky-200"
                          : "bg-amber-400/15 border-amber-300/35 text-amber-200"
                      }`}
                    >
                      {slot.event.variant === "snow" ? (
                        <Snowflake className="w-3 h-3" />
                      ) : (
                        <Sunrise className="w-3 h-3" />
                      )}
                      {variantName}
                    </span>
                  )}
                  <span className="text-base font-bold uppercase tracking-wider text-slate-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                    {mapName}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
