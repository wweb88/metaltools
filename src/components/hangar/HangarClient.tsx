"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Plane,
  Loader2,
  Search,
  X,
  Gauge,
  Heart,
  RotateCw,
  Flame,
  Zap,
  Radar,
  Calculator,
  Crosshair,
  Shield,
  Sparkles,
  ChevronRight,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  ROLE_COLORS,
  SYSTEM_RESOURCE_META,
  fetchGameData,
  type AircraftRoleCode,
  type GameAbility,
  type GameAircraft,
  type GameData,
  type GameUpgradeNode,
} from "@/lib/game-data";

type SortOption =
  | "hangarDesc"
  | "hangarAsc"
  | "nameAsc"
  | "speedDesc"
  | "hpDesc"
  | "turnDesc"
  | "fuelDesc";

const ROLE_ORDER: AircraftRoleCode[] = ["LGT", "MED", "HVY", "INT", "ATK"];

const ROLE_ICON_PATHS: Record<AircraftRoleCode, string> = {
  LGT: "/assets/planes/roles/role-light-fighter-bg.png",
  MED: "/assets/planes/roles/role-medium-fighter-bg.png",
  HVY: "/assets/planes/roles/role-heavy-fighter-bg.png",
  INT: "/assets/planes/roles/role-interceptor-bg.png",
  ATK: "/assets/planes/roles/role-attack-bg.png",
};

const ROLE_KEY_MAP: Record<AircraftRoleCode, "Light Fighter" | "Medium Fighter" | "Heavy Fighter" | "Interceptor" | "Attack"> = {
  LGT: "Light Fighter",
  MED: "Medium Fighter",
  HVY: "Heavy Fighter",
  INT: "Interceptor",
  ATK: "Attack",
};

function RoleIcon({ role, className = "w-4 h-4" }: { role: AircraftRoleCode; className?: string }) {
  return (
    <img
      src={ROLE_ICON_PATHS[role]}
      alt={role}
      className={cn("object-contain shrink-0", className)}
    />
  );
}

function StatMiniBar({
  icon: Icon,
  label,
  value,
  pct,
  colorClass,
  barColor,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  pct: number;
  colorClass: string;
  barColor: string;
}) {
  return (
    <div className="bg-black/45 border border-white/5 rounded-lg px-2.5 py-2 space-y-1">
      <div className="flex items-center justify-between gap-1">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-gray-400">
          <Icon className={cn("w-3.5 h-3.5 shrink-0", colorClass)} />
          {label}
        </span>
        <span className="text-[14px] font-black text-white tabular-nums leading-none">
          {value}
        </span>
      </div>
      <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${Math.max(8, Math.min(100, pct))}%`, backgroundColor: barColor }}
        />
      </div>
    </div>
  );
}

function guidanceTint(iconUrl?: string | null, weaponType?: string): string {
  if (weaponType === "ModuleType_gun") return "#4ade80";
  const u = (iconUrl || "").toLowerCase();
  if (u.includes("heat-seeking") || u.includes("look-and-shoot")) return "#ff5a5a";
  if (u.includes("radar") || u.includes("manual")) return "#38bdf8";
  if (u.includes("beam-riding")) return "#a78bfa";
  if (u.includes("unguided")) return "#fbbf24";
  return "#e2e8f0";
}

function GuidanceGlyph({
  src,
  weaponType,
  alt,
}: {
  src: string;
  weaponType: string;
  alt: string;
}) {
  const color = guidanceTint(src, weaponType);
  return (
    <span
      role="img"
      aria-label={alt}
      title={alt}
      className="w-6 h-6 shrink-0 inline-block"
      style={{
        backgroundColor: color,
        WebkitMaskImage: `url('${src}')`,
        WebkitMaskSize: "contain",
        WebkitMaskRepeat: "no-repeat",
        WebkitMaskPosition: "center",
        maskImage: `url('${src}')`,
        maskSize: "contain",
        maskRepeat: "no-repeat",
        maskPosition: "center",
      }}
    />
  );
}

function AbilityCard({
  ability,
  variant,
  language,
  badgeLabel,
  levelShort,
  maxLevelShort,
}: {
  ability: GameAbility;
  variant: "active" | "passive";
  language: "es" | "en";
  badgeLabel: string;
  levelShort: string;
  maxLevelShort: string;
}) {
  const [selectedLevel, setSelectedLevel] = useState(1);
  const maxLv = Math.max(1, ability.maxLevel);
  const lvlIdx = Math.min(Math.max(selectedLevel - 1, 0), maxLv - 1);
  const isActive = variant === "active";

  const resolvedDesc =
    ability.descriptionsByLevel?.[language]?.[lvlIdx] ||
    ability.descriptionsByLevel?.en?.[lvlIdx] ||
    ability.description[language] ||
    ability.description.en;

  const bonuses = (ability.levelBonuses ?? []).filter(
    (b) => (b.values[language]?.length || b.values.en?.length) > 0
  );

  const BadgeIcon = isActive ? Sparkles : Shield;

  return (
    <div
      className={cn(
        "rounded-xl border p-3.5 flex flex-col gap-2.5",
        isActive
          ? "bg-amber-500/10 border-amber-400/30"
          : "bg-violet-500/10 border-violet-400/30"
      )}
    >
      <div className="flex items-start gap-3">
        {ability.icon && (
          <img
            src={ability.icon}
            alt={ability.name[language] || ability.name.en}
            className="w-14 h-14 object-contain shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.7)]"
          />
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider",
                isActive ? "text-amber-300" : "text-violet-300"
              )}
            >
              <BadgeIcon className="w-3.5 h-3.5" />
              {badgeLabel}
            </span>

            {maxLv > 1 ? (
              <div
                className="inline-flex items-center gap-0.5 rounded-lg bg-black/45 border border-white/10 p-0.5 shrink-0"
                role="group"
                aria-label={`${levelShort} 1-${maxLv}`}
              >
                <span className="text-[11px] font-bold text-gray-400 px-1.5">
                  {levelShort}
                </span>
                {Array.from({ length: maxLv }, (_, idx) => {
                  const lv = idx + 1;
                  const active = lv === lvlIdx + 1;
                  return (
                    <button
                      key={lv}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedLevel(lv)}
                      className={cn(
                        "min-w-[24px] h-6 px-1.5 rounded-md text-xs font-black tabular-nums transition-colors cursor-pointer",
                        active
                          ? isActive
                            ? "bg-amber-400 text-black shadow-sm"
                            : "bg-violet-400 text-black shadow-sm"
                          : "text-gray-300 hover:text-white hover:bg-white/10"
                      )}
                    >
                      {lv}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span
                className={cn(
                  "text-xs font-bold shrink-0",
                  isActive ? "text-amber-200/80" : "text-violet-200/80"
                )}
              >
                {maxLevelShort} {maxLv}
              </span>
            )}
          </div>

          <p className="text-[15px] font-black text-white">
            {ability.name[language] || ability.name.en}
          </p>
          <p className="text-[13px] text-gray-200 leading-snug">
            {resolvedDesc}
          </p>
        </div>
      </div>

      {bonuses.length > 0 && (
        <div className="border-t border-white/10 pt-2 space-y-1.5">
          {bonuses.map((bonus, bi) => {
            const vals = bonus.values[language]?.length
              ? bonus.values[language]
              : bonus.values.en;
            const label = bonus.label[language] || bonus.label.en;
            return (
              <div
                key={`${label}-${bi}`}
                className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1"
              >
                <span className="text-[11px] font-bold uppercase tracking-wide text-gray-400">
                  {label}
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {vals.map((val, vi) => {
                    const lv = vi + 1;
                    const active = lv === lvlIdx + 1;
                    return (
                      <button
                        key={`${lv}-${val}`}
                        type="button"
                        onClick={() => setSelectedLevel(lv)}
                        title={`${levelShort} ${lv}`}
                        className={cn(
                          "px-1.5 py-0.5 rounded border text-xs font-extrabold tabular-nums transition-colors cursor-pointer",
                          active
                            ? isActive
                              ? "bg-amber-400/25 border-amber-300/70 text-amber-100"
                              : "bg-violet-400/25 border-violet-300/70 text-violet-100"
                            : "bg-black/35 border-white/10 text-gray-400 hover:text-gray-200 hover:border-white/25"
                        )}
                      >
                        {val}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const GAME_MODE_META: Record<
  number,
  {
    icon: string;
    short: { es: string; en: string };
    full: { es: string; en: string };
  }
> = {
  1: {
    icon: "/assets/images/modsGames/Gamemode-icons-control-points.webp",
    short: { es: "SA", en: "AS" },
    full: { es: "Superioridad Aérea", en: "Air Superiority" },
  },
  2: {
    icon: "/assets/images/modsGames/Gamemode-icons-death-match.webp",
    short: { es: "CME", en: "TDM" },
    full: { es: "Combate a Muerte", en: "Team Deathmatch" },
  },
  3: {
    icon: "/assets/images/modsGames/PriorityTarget.webp",
    short: { es: "OP", en: "PT" },
    full: { es: "Objetivo Prioritario", en: "Priority Target" },
  },
};

function shortTrackTabLabel(
  type: string,
  language: "es" | "en",
  fallbackLabel: (t: string) => string
): string {
  const map: Record<string, { es: string; en: string }> = {
    fuselage: { es: "Fuselaje", en: "Fuselage" },
    engines: { es: "Motores", en: "Engines" },
    avionics: { es: "Aviónica", en: "Avionics" },
    "cannons-assault": { es: "Cañones", en: "Cannons" },
    "cannons-precision": { es: "Cañones", en: "Cannons" },
    "cannons-assault-gun-pod": { es: "Cont. Cañón", en: "Gun Pod" },
    "cannons-assault-gun-pod-no-aimassist": { es: "Cont. Cañón", en: "Gun Pod" },
    "cannons-precision-gun-pod": { es: "Cont. Cañón", en: "Gun Pod" },
    "missile-ir": { es: "Misil IR", en: "IR Missile" },
    "missile-ar": { es: "Misil AR", en: "AR Missile" },
    "missile-sar": { es: "Misil SAR", en: "SAR Missile" },
    "missile-br": { es: "Misil BR", en: "BR Missile" },
    rockets: { es: "Cohetes", en: "Rockets" },
  };
  return map[type]?.[language] || fallbackLabel(type);
}

function RecommendedBuildPanel({
  plane,
  language,
  title,
  modsLabel,
  levelAbbr,
  pathLabel,
  hoverNodeHint,
  trackLabel,
}: {
  plane: GameAircraft;
  language: "es" | "en";
  title: string;
  modsLabel: string;
  levelAbbr: string;
  pathLabel: string;
  hoverNodeHint: string;
  trackLabel: (type: string) => string;
}) {
  const builds = plane.recommendedBuilds ?? [];
  const [selectedBuildIdx, setSelectedBuildIdx] = useState(0);
  const [selectedSysIdx, setSelectedSysIdx] = useState(0);
  const [hoveredNode, setHoveredNode] = useState<GameUpgradeNode | null>(null);
  const [pinnedNode, setPinnedNode] = useState<GameUpgradeNode | null>(null);

  if (builds.length === 0 || plane.systems.length === 0) return null;

  const activeNode = hoveredNode ?? pinnedNode;
  const clearNodeInfo = () => {
    setHoveredNode(null);
    setPinnedNode(null);
  };

  const safeBuildIdx = Math.min(selectedBuildIdx, builds.length - 1);
  const currentBuild = builds[safeBuildIdx];
  const safeSysIdx = Math.min(selectedSysIdx, plane.systems.length - 1);
  const activeSys = plane.systems[safeSysIdx];
  const trackColor = SYSTEM_RESOURCE_META[activeSys.resourceKey].color;
  const choices = currentBuild.trackChoices[activeSys.id] ?? [0, 0, 0, 0];
  const nodes = activeSys.nodes ?? [];

  const getNode = (level: number, option: number) =>
    nodes.find((n) => n.level === level && n.option === option) ?? null;

  const branchA = activeSys.branchNames?.[0]?.[language] || activeSys.branchNames?.[0]?.en || "";
  const branchB = activeSys.branchNames?.[1]?.[language] || activeSys.branchNames?.[1]?.en || "";

  // Build crisp orthogonal stepped SVG path across 8 columns (viewBox 800 x 132)
  const yMid = 66;
  const yTop = 32;
  const yBot = 100;
  const yFor = (opt: number) => (opt === 1 ? yBot : yTop);

  const chosenYs = [yFor(choices[0] ?? 0), yFor(choices[1] ?? 0), yFor(choices[2] ?? 0), yFor(choices[3] ?? 0)];
  const activePathD = [
    `M 50 ${yMid}`,
    `L 400 ${yMid}`,
    `L 400 ${chosenYs[0]}`,
    `L 450 ${chosenYs[0]}`,
    `L 500 ${chosenYs[0]}`,
    `L 500 ${chosenYs[1]}`,
    `L 550 ${chosenYs[1]}`,
    `L 600 ${chosenYs[1]}`,
    `L 600 ${chosenYs[2]}`,
    `L 650 ${chosenYs[2]}`,
    `L 700 ${chosenYs[2]}`,
    `L 700 ${chosenYs[3]}`,
    `L 750 ${chosenYs[3]}`,
  ].join(" ");

  return (
    <div className="space-y-2">
      <div className="rounded-2xl bg-[#090f1d]/90 border border-white/10 p-4 space-y-3.5 shadow-[0_12px_30px_rgba(0,0,0,0.4)]">
        {/* Top Bar: Title + Mode Switcher/Badges + Poster Button */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-sm font-black uppercase tracking-wider text-white">
              {title}
            </h3>
            <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[11px] font-bold uppercase tracking-wider text-gray-300">
              {pathLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mode switcher when aircraft has multiple distinct builds */}
            {builds.length > 1 ? (
              <div
                className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-black/50 border border-white/10 p-1"
                role="tablist"
              >
                {builds.map((b, bi) => {
                  const active = bi === safeBuildIdx;
                  const label = b.modes
                    .map((m) => GAME_MODE_META[m]?.short[language] || `M${m}`)
                    .join(" + ");
                  const titleFull = b.modes
                    .map((m) => GAME_MODE_META[m]?.full[language] || `Mode ${m}`)
                    .join(" · ");
                  return (
                    <button
                      key={b.modes.join("-")}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      title={titleFull}
                      onClick={() => {
                        setSelectedBuildIdx(bi);
                        clearNodeInfo();
                      }}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer",
                        active
                          ? "bg-[var(--color-gaming-accent)] text-black shadow-[0_0_12px_rgba(0,229,255,0.3)]"
                          : "text-gray-300 hover:text-white hover:bg-white/10"
                      )}
                    >
                      <span className="inline-flex items-center -space-x-1">
                        {b.modes.map((m) =>
                          GAME_MODE_META[m] ? (
                            <img
                              key={m}
                              src={GAME_MODE_META[m].icon}
                              alt=""
                              className={cn(
                                "w-4 h-4 object-contain",
                                active && "brightness-0"
                              )}
                            />
                          ) : null
                        )}
                      </span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="inline-flex flex-wrap items-center gap-1.5">
                {currentBuild.modes.map((m) => {
                  const meta = GAME_MODE_META[m];
                  if (!meta) return null;
                  return (
                    <span
                      key={m}
                      title={meta.full[language]}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/45 border border-white/10 text-xs font-bold text-gray-200"
                    >
                      <img src={meta.icon} alt="" className="w-4 h-4 object-contain" />
                      <span>
                        {currentBuild.modes.length === 1
                          ? meta.full[language]
                          : meta.short[language]}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Recommended Mods Strip */}
        {currentBuild.mods.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mr-1">
              {modsLabel}:
            </span>
            {currentBuild.mods.map((mod) => (
              <span
                key={`${mod.id}-${mod.legacyId}`}
                className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-lg bg-black/45 border border-white/10 text-xs font-bold text-gray-100"
              >
                {mod.icon && (
                  <img
                    src={mod.icon}
                    alt={mod.name[language] || mod.name.en}
                    className="w-6 h-6 object-contain shrink-0"
                  />
                )}
                <span>{mod.name[language] || mod.name.en}</span>
              </span>
            ))}
          </div>
        )}

        {/* System Track Tabs (Image 2 style) */}
        <div className="flex justify-center">
          <div className="inline-flex flex-wrap justify-center items-center gap-1.5 rounded-xl bg-black/45 border border-white/10 p-1.5">
            {plane.systems.map((sys, idx) => {
              const active = idx === safeSysIdx;
              const col = SYSTEM_RESOURCE_META[sys.resourceKey].color;
              return (
                <button
                  key={sys.id}
                  type="button"
                  onClick={() => {
                    setSelectedSysIdx(idx);
                    clearNodeInfo();
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-black uppercase tracking-wider border transition-all cursor-pointer",
                    active
                      ? "text-white shadow-sm"
                      : "border-transparent text-gray-400 hover:text-white hover:bg-white/5"
                  )}
                  style={
                    active
                      ? {
                          borderColor: `${col}AA`,
                          backgroundColor: `${col}22`,
                          boxShadow: `0 0 14px ${col}25`,
                        }
                      : undefined
                  }
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: col }}
                  />
                  <span>{shortTrackTabLabel(sys.type, language, trackLabel)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Fixed NVL. 1-8 Upgrade Tree Diagram */}
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[660px] flex items-stretch gap-3">
            {/* Branch Names Left Column */}
            <div className="w-[126px] shrink-0 flex flex-col">
              <div className="h-5" aria-hidden="true" />
              <div className="h-[132px] flex flex-col justify-between py-[14px]">
                <div className="h-9 flex items-center justify-center px-2 rounded-lg bg-black/55 border border-white/15 text-[11px] font-black uppercase tracking-wider text-gray-200 text-center leading-tight">
                  {branchA || "—"}
                </div>
                <div className="h-9 flex items-center justify-center px-2 rounded-lg bg-black/55 border border-white/15 text-[11px] font-black uppercase tracking-wider text-gray-200 text-center leading-tight">
                  {branchB || "—"}
                </div>
              </div>
            </div>

            {/* 8-Column Tree */}
            <div className="flex-1 min-w-0">
              <div className="grid grid-cols-8 h-5 items-center">
                {Array.from({ length: 8 }, (_, i) => (
                  <span
                    key={i}
                    className="text-[11px] font-bold uppercase tracking-wider text-gray-400 text-center tabular-nums"
                  >
                    {levelAbbr} {i + 1}
                  </span>
                ))}
              </div>

              <div className="relative h-[132px]">
                {/* Connector Lines SVG */}
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox="0 0 800 132"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {/* Background inactive guide rails */}
                  <path
                    d={`M 50 ${yMid} L 400 ${yMid} M 400 ${yTop} L 750 ${yTop} M 400 ${yBot} L 750 ${yBot} M 400 ${yTop} L 400 ${yBot}`}
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="2"
                  />
                  {/* Glowing fixed recommended path */}
                  <path
                    d={activePathD}
                    fill="none"
                    stroke={trackColor}
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ filter: `drop-shadow(0 0 6px ${trackColor})` }}
                  />
                </svg>

                {/* Node Tiles */}
                <div className="relative z-10 grid grid-cols-8 h-full">
                  {[1, 2, 3, 4].map((lv) => {
                    const node = getNode(lv, 0);
                    const isActive =
                      activeNode?.level === lv && activeNode?.option === 0;
                    return (
                      <div key={lv} className="flex items-center justify-center">
                        <button
                          type="button"
                          onPointerEnter={(e) => {
                            if (e.pointerType === "mouse") setHoveredNode(node);
                          }}
                          onPointerLeave={(e) => {
                            if (e.pointerType === "mouse") clearNodeInfo();
                          }}
                          onFocus={() => setHoveredNode(node)}
                          onBlur={() => setHoveredNode(null)}
                          onClick={() =>
                            setPinnedNode((prev) =>
                              prev?.level === node?.level && prev?.option === node?.option
                                ? null
                                : node
                            )
                          }
                          aria-label={`${levelAbbr} ${lv} ${node?.name[language] || ""}`}
                          className={cn(
                            "w-12 h-12 rounded-xl border flex items-center justify-center transition-transform hover:scale-105 cursor-pointer",
                            isActive && "ring-2 ring-white/90"
                          )}
                          style={{
                            background: `linear-gradient(145deg, ${trackColor}, ${trackColor}CC)`,
                            borderColor: "rgba(255,255,255,0.45)",
                            boxShadow: `0 0 14px ${trackColor}55`,
                          }}
                        >
                          {node?.icon && (
                            <img
                              src={node.icon}
                              alt=""
                              className="w-7 h-7 object-contain drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
                            />
                          )}
                        </button>
                      </div>
                    );
                  })}

                  {[5, 6, 7, 8].map((lv, ci) => {
                    const chosenOpt = choices[ci] ?? 0;
                    return (
                      <div
                        key={lv}
                        className="flex flex-col items-center justify-between py-[8px]"
                      >
                        {[0, 1].map((opt) => {
                          const node = getNode(lv, opt);
                          const isChosen = opt === chosenOpt;
                          const isActive =
                            activeNode?.level === lv && activeNode?.option === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onPointerEnter={(e) => {
                                if (e.pointerType === "mouse") setHoveredNode(node);
                              }}
                              onPointerLeave={(e) => {
                                if (e.pointerType === "mouse") clearNodeInfo();
                              }}
                              onFocus={() => setHoveredNode(node)}
                              onBlur={() => setHoveredNode(null)}
                              onClick={() =>
                                setPinnedNode((prev) =>
                                  prev?.level === node?.level && prev?.option === node?.option
                                    ? null
                                    : node
                                )
                              }
                              aria-label={`${levelAbbr} ${lv} ${opt === 0 ? branchA : branchB} ${node?.name[language] || ""}`}
                              className={cn(
                                "w-12 h-12 rounded-xl border flex items-center justify-center transition-transform hover:scale-105 cursor-pointer",
                                !isChosen && "bg-[#070c16] border-white/10",
                                isActive && "ring-2 ring-white/90"
                              )}
                              style={
                                isChosen
                                  ? {
                                      background: `linear-gradient(145deg, ${trackColor}, ${trackColor}CC)`,
                                      borderColor: "rgba(255,255,255,0.65)",
                                      boxShadow: `0 0 18px ${trackColor}75`,
                                    }
                                  : undefined
                              }
                            >
                              {node?.icon && (
                                <img
                                  src={node.icon}
                                  alt=""
                                  className={cn(
                                    "w-7 h-7 object-contain",
                                    isChosen
                                      ? "drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
                                      : "opacity-40"
                                  )}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Read-Only Node Stat Footer */}
        <div className="min-h-[34px] rounded-xl bg-black/40 border border-white/5 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          {activeNode ? (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="px-1.5 py-0.5 rounded font-black text-black shrink-0 tabular-nums"
                  style={{ backgroundColor: trackColor }}
                >
                  {levelAbbr} {activeNode.level}
                </span>
                <span className="font-bold text-white truncate">
                  {activeNode.name[language] || activeNode.name.en}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {activeNode.stats.map((st, si) => {
                  const isGood = st.beneficial ? st.pct > 0 : st.pct < 0;
                  return (
                    <span
                      key={si}
                      className={cn(
                        "px-2 py-0.5 rounded border font-extrabold tabular-nums",
                        isGood
                          ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                          : "bg-rose-500/15 border-rose-400/35 text-rose-300"
                      )}
                    >
                      {st.label[language] || st.label.en}{" "}
                      {st.pct > 0 ? `+${st.pct}%` : `${st.pct}%`}
                    </span>
                  );
                })}
              </div>
            </>
          ) : (
            <span className="text-gray-400">{hoverNodeHint}</span>
          )}
        </div>
      </div>
    </div>
  );
}

export function HangarClient() {
  const { t, language } = useLanguage();
  const [gameData, setGameData] = useState<GameData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedRole, setSelectedRole] = useState<AircraftRoleCode | "ALL">("ALL");
  const [onlyWithBuild, setOnlyWithBuild] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("hangarDesc");
  const [activePlane, setActivePlane] = useState<GameAircraft | null>(null);

  // Load game data
  useEffect(() => {
    fetchGameData()
      .then((data) => {
        if (data) setGameData(data);
      })
      .finally(() => setLoading(false));
  }, []);

  // Close modal on Escape
  useEffect(() => {
    if (!activePlane) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActivePlane(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [activePlane]);

  const traitsMap = useMemo(() => {
    const map = new Map<string, { name: string; description: string; icon: string | null }>();
    for (const tr of gameData?.traits ?? []) {
      const name = tr.name[language] || tr.name.en;
      if (!name) continue;
      map.set(tr.id, {
        name,
        description: tr.description[language] || tr.description.en || "",
        icon: tr.icon || null,
      });
    }
    return map;
  }, [gameData, language]);

  // Max stats across roster for proportional mini progress bars
  const maxStats = useMemo(() => {
    const list = gameData?.aircraft ?? [];
    if (!list.length) {
      return {
        hp: 200,
        abSpeedKmh: 1600,
        cruiseSpeedKmh: 1000,
        abAccel: 60,
        turnRate: 50,
        fuelSec: 25,
        fuelRegenSec: 20,
        radarRangeM: 12000,
      };
    }
    return {
      hp: Math.max(...list.map((a) => a.baseStats.hp), 1),
      abSpeedKmh: Math.max(...list.map((a) => a.baseStats.abSpeedKmh), 1),
      cruiseSpeedKmh: Math.max(...list.map((a) => a.baseStats.cruiseSpeedKmh), 1),
      abAccel: Math.max(...list.map((a) => a.baseStats.abAccel), 1),
      turnRate: Math.max(...list.map((a) => a.baseStats.turnRate), 1),
      fuelSec: Math.max(...list.map((a) => a.baseStats.fuelSec), 1),
      fuelRegenSec: Math.max(...list.map((a) => a.baseStats.fuelRegenSec), 1),
      radarRangeM: Math.max(...list.map((a) => a.baseStats.radarRangeM), 1),
    };
  }, [gameData]);

  const roleCounts = useMemo(() => {
    const counts: Record<AircraftRoleCode, number> = {
      LGT: 0,
      MED: 0,
      HVY: 0,
      INT: 0,
      ATK: 0,
    };
    for (const a of gameData?.aircraft ?? []) {
      if (a.role in counts) counts[a.role] += 1;
    }
    return counts;
  }, [gameData]);

  const buildCount = useMemo(
    () =>
      (gameData?.aircraft ?? []).filter(
        (a) => (a.recommendedBuilds?.length ?? 0) > 0
      ).length,
    [gameData]
  );

  const filteredAircraft = useMemo(() => {
    const list = gameData?.aircraft ?? [];
    const q = searchQuery.trim().toLowerCase();

    const filtered = list.filter((a) => {
      if (selectedRole !== "ALL" && a.role !== selectedRole) return false;
      if (onlyWithBuild && !(a.recommendedBuilds && a.recommendedBuilds.length > 0)) {
        return false;
      }
      if (!q) return true;
      const hangarToken = `h${a.hangarLevel}`;
      const traitText = a.traits
        .map((tid) => traitsMap.get(tid)?.name || "")
        .join(" ")
        .toLowerCase();
      return (
        a.displayName.toLowerCase().includes(q) ||
        a.designation.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        hangarToken.includes(q) ||
        traitText.includes(q)
      );
    });

    const sorted = [...filtered];
    switch (sortBy) {
      case "hangarDesc":
        sorted.sort((a, b) => b.hangarLevel - a.hangarLevel || b.sortOrder - a.sortOrder);
        break;
      case "hangarAsc":
        sorted.sort((a, b) => a.hangarLevel - b.hangarLevel || a.sortOrder - b.sortOrder);
        break;
      case "nameAsc":
        sorted.sort((a, b) => a.displayName.localeCompare(b.displayName));
        break;
      case "speedDesc":
        sorted.sort((a, b) => b.baseStats.abSpeedKmh - a.baseStats.abSpeedKmh);
        break;
      case "hpDesc":
        sorted.sort((a, b) => b.baseStats.hp - a.baseStats.hp);
        break;
      case "turnDesc":
        sorted.sort((a, b) => b.baseStats.turnRate - a.baseStats.turnRate);
        break;
      case "fuelDesc":
        sorted.sort((a, b) => b.baseStats.fuelSec - a.baseStats.fuelSec);
        break;
    }
    return sorted;
  }, [gameData, selectedRole, onlyWithBuild, searchQuery, sortBy, traitsMap]);

  const trackLabel = (type: string) =>
    gameData?.upgradeCosts.systemTrackTypes[type]?.label[language] || type;

  const resourceIcon = (key: keyof typeof SYSTEM_RESOURCE_META) =>
    gameData?.resources[key]?.icon || SYSTEM_RESOURCE_META[key].icon;

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 md:px-8 py-4 md:py-6 space-y-4 text-[15px]">
      {/* Compact Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-[var(--color-gaming-accent)]/10 border border-[var(--color-gaming-accent)]/30 shrink-0">
            <Plane className="w-6 h-6 text-[var(--color-gaming-accent)]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-[var(--color-gaming-accent)] to-[#00ff9d]">
                {t.hangarPage.title}
              </h1>
              {gameData && (
                <span className="px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider rounded-full bg-white/5 border border-white/10 text-gray-300">
                  {gameData.meta.aircraftCount} {t.hangarPage.aircraftCount}
                </span>
              )}
            </div>
            <p className="text-sm text-gray-400 truncate">
              {language === "es"
                ? "Catálogo oficial extraído del juego con stats base, rasgos, habilidades y armamento."
                : "Official aircraft catalog extracted from the game with base stats, traits, abilities, and weapons."}
            </p>
          </div>
        </div>
      </header>

      {/* Unified Filter & Sort Toolbar */}
      <section className="glass-panel rounded-xl p-3.5 space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.hangarPage.searchPlaceholder}
              className="w-full bg-black/60 border border-white/15 rounded-lg pl-9 pr-8 py-2 text-[15px] text-white placeholder:text-gray-500 focus:outline-none focus:border-[var(--color-gaming-accent)] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Sort */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-400 hidden sm:inline">
              {t.hangarPage.sortLabel}:
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="bg-black/60 border border-white/15 rounded-lg px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-[var(--color-gaming-accent)]"
            >
              <option value="hangarDesc">{t.hangarPage.sortOptions.hangarDesc}</option>
              <option value="hangarAsc">{t.hangarPage.sortOptions.hangarAsc}</option>
              <option value="nameAsc">{t.hangarPage.sortOptions.nameAsc}</option>
              <option value="speedDesc">{t.hangarPage.sortOptions.speedDesc}</option>
              <option value="hpDesc">{t.hangarPage.sortOptions.hpDesc}</option>
              <option value="turnDesc">{t.hangarPage.sortOptions.turnDesc}</option>
              <option value="fuelDesc">{t.hangarPage.sortOptions.fuelDesc}</option>
            </select>
          </div>
        </div>

        {/* Role filter pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedRole("ALL")}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wider border transition-all cursor-pointer",
              selectedRole === "ALL"
                ? "bg-white text-black border-white shadow-[0_0_12px_rgba(255,255,255,0.2)]"
                : "bg-black/40 border-white/10 text-gray-300 hover:text-white hover:border-white/25"
            )}
          >
            {t.hangarPage.allShort} ({gameData?.aircraft.length ?? 0})
          </button>

          {ROLE_ORDER.map((role) => {
            const isSelected = selectedRole === role;
            const roleColor = ROLE_COLORS[role];
            return (
              <button
                key={role}
                type="button"
                onClick={() => setSelectedRole(isSelected ? "ALL" : role)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wider border transition-all cursor-pointer",
                  isSelected
                    ? "text-white shadow-md"
                    : "bg-black/40 border-white/10 text-gray-300 hover:text-white hover:border-white/25"
                )}
                style={
                  isSelected
                    ? {
                        backgroundColor: `${roleColor}33`,
                        borderColor: roleColor,
                        boxShadow: `0 0 14px ${roleColor}30`,
                      }
                    : undefined
                }
              >
                <RoleIcon role={role} className="w-4 h-4" />
                <span>{t.hangarPage.roles[ROLE_KEY_MAP[role]]}</span>
                <span className="text-gray-400 font-bold">({roleCounts[role]})</span>
              </button>
            );
          })}

          <span className="hidden sm:block h-5 w-px bg-white/10 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setOnlyWithBuild((v) => !v)}
            aria-pressed={onlyWithBuild}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wider border transition-all cursor-pointer",
              onlyWithBuild
                ? "bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.3)]"
                : "bg-black/40 border-emerald-500/30 text-emerald-300/85 hover:text-emerald-200 hover:border-emerald-400/60"
            )}
          >
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span>{t.hangarPage.withBuildFilter}</span>
            <span className="opacity-80 font-bold">({buildCount})</span>
          </button>
        </div>
      </section>

      {/* Aircraft Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-10 h-10 text-[var(--color-gaming-accent)] animate-spin" />
        </div>
      ) : filteredAircraft.length === 0 ? (
        <div className="glass-panel rounded-xl p-12 text-center text-gray-400">
          {t.hangarPage.noResults}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredAircraft.map((plane) => {
            const roleColor = ROLE_COLORS[plane.role];
            const desc = plane.description[language] || plane.description.en;
            const traitEntries = plane.traits
              .map((tid) => traitsMap.get(tid))
              .filter(
                (x): x is { name: string; description: string; icon: string | null } =>
                  Boolean(x)
              );

            // Weapon system chips (unique non-core tracks)
            const weaponChips = Array.from(
              new Map(
                plane.systems
                  .filter(
                    (s) =>
                      s.type !== "fuselage" &&
                      s.type !== "engines" &&
                      s.type !== "avionics"
                  )
                  .map((s) => [s.resourceKey, s])
              ).values()
            );

            const hasBuild = Boolean(
              plane.recommendedBuilds && plane.recommendedBuilds.length > 0
            );

            return (
              <article
                key={plane.id}
                onClick={() => setActivePlane(plane)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActivePlane(plane);
                  }
                }}
                className={cn(
                  "group glass-panel rounded-2xl p-3.5 border hover:border-[var(--color-gaming-accent)]/60 hover:shadow-[0_0_28px_rgba(0,229,255,0.14)] transition-all duration-200 flex flex-col gap-3 cursor-pointer",
                  hasBuild
                    ? "border-emerald-400/40 shadow-[0_0_22px_rgba(16,185,129,0.12)]"
                    : "border-white/10"
                )}
                style={{ borderTop: `3px solid ${roleColor}` }}
              >
                {/* Top Badges Row */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-black uppercase tracking-wider text-white shrink-0"
                    style={{
                      backgroundColor: `${roleColor}33`,
                      border: `1px solid ${roleColor}88`,
                    }}
                  >
                    <RoleIcon role={plane.role} className="w-3.5 h-3.5" />
                    {plane.role}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {hasBuild && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-black uppercase tracking-wider bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.28)]">
                        <Wrench className="w-3 h-3 shrink-0" />
                        {t.hangarPage.buildBadge}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md text-xs font-black bg-white/5 border border-white/15 text-gray-200 tabular-nums">
                      H{plane.hangarLevel}
                    </span>
                  </div>
                </div>

                {/* Aircraft Render Stage */}
                <div className="relative h-36 rounded-xl bg-gradient-to-b from-[#0b101c] via-[#10182a] to-[#0b101c] border border-white/5 flex items-center justify-center p-2 overflow-hidden">
                  <div
                    className="absolute inset-0 opacity-20 blur-2xl pointer-events-none"
                    style={{
                      background: `radial-gradient(circle at 50% 60%, ${roleColor}, transparent 70%)`,
                    }}
                  />
                  {plane.cardImage ? (
                    <img
                      src={plane.cardImage}
                      alt={plane.displayName}
                      loading="lazy"
                      className="relative z-10 max-h-full max-w-full object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.75)] group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : plane.icon ? (
                    <img
                      src={plane.icon}
                      alt={plane.displayName}
                      className="relative z-10 h-16 w-16 object-contain opacity-80"
                    />
                  ) : (
                    <Plane className="w-12 h-12 text-gray-600" />
                  )}

                  {/* Subtle Trait Pills */}
                  {traitEntries.length > 0 && (
                    <div className="absolute bottom-1.5 left-1.5 right-1.5 flex flex-wrap gap-1 z-20">
                      {traitEntries.slice(0, 2).map((tr) => (
                        <span
                          key={tr.name}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/75 border border-white/15 backdrop-blur-sm text-[11px] font-bold text-cyan-200 leading-none"
                        >
                          {tr.icon && (
                            <img
                              src={tr.icon}
                              alt=""
                              className="w-3.5 h-3.5 object-contain shrink-0"
                            />
                          )}
                          {tr.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Name + 1-line Description */}
                <div className="space-y-0.5 min-w-0">
                  <h2 className="text-[17px] font-black text-white uppercase tracking-wide truncate group-hover:text-[var(--color-gaming-accent)] transition-colors">
                    {plane.displayName}
                  </h2>
                  {desc && (
                    <p className="text-[13px] text-gray-400 line-clamp-1">
                      {desc}
                    </p>
                  )}
                </div>

                {/* 4-Stat Visual Telemetry Grid (2x2) */}
                <div className="grid grid-cols-2 gap-1.5">
                  <StatMiniBar
                    icon={Heart}
                    label={t.hangarPage.stats.hp}
                    value={`${plane.baseStats.hp}`}
                    pct={(plane.baseStats.hp / maxStats.hp) * 100}
                    colorClass="text-emerald-400"
                    barColor="#34d399"
                  />
                  <StatMiniBar
                    icon={Gauge}
                    label={t.hangarPage.stats.speedShort}
                    value={`${plane.baseStats.abSpeedKmh}`}
                    pct={(plane.baseStats.abSpeedKmh / maxStats.abSpeedKmh) * 100}
                    colorClass="text-cyan-400"
                    barColor="#22d3ee"
                  />
                  <StatMiniBar
                    icon={RotateCw}
                    label={t.hangarPage.stats.turn}
                    value={`${plane.baseStats.turnRate}°`}
                    pct={(plane.baseStats.turnRate / maxStats.turnRate) * 100}
                    colorClass="text-violet-400"
                    barColor="#a78bfa"
                  />
                  <StatMiniBar
                    icon={Flame}
                    label={t.hangarPage.stats.fuel}
                    value={`${plane.baseStats.fuelSec}s`}
                    pct={(plane.baseStats.fuelSec / maxStats.fuelSec) * 100}
                    colorClass="text-amber-400"
                    barColor="#fbbf24"
                  />
                </div>

                {/* Footer: Weapon system chips + View specs */}
                <div className="flex items-center justify-between gap-2 pt-1.5 mt-auto border-t border-white/5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {weaponChips.map((chip) => {
                      const meta = SYSTEM_RESOURCE_META[chip.resourceKey];
                      return (
                        <span
                          key={chip.id}
                          className="relative group/chip inline-flex items-center shrink-0"
                        >
                          <img
                            src={resourceIcon(chip.resourceKey)}
                            alt={meta.short[language]}
                            className="w-8 h-8 object-contain opacity-95 transition-transform duration-150 group-hover/chip:scale-110"
                          />
                          <span
                            role="tooltip"
                            className="pointer-events-none opacity-0 group-hover/chip:opacity-100 transition-opacity duration-150 absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-lg bg-[#0b0f19]/95 border text-xs font-extrabold uppercase tracking-wider text-white whitespace-nowrap shadow-[0_6px_20px_rgba(0,0,0,0.7)] z-30 inline-flex items-center gap-1.5"
                            style={{ borderColor: `${meta.color}88` }}
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: meta.color }}
                            />
                            {meta.short[language]}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 text-xs font-extrabold uppercase tracking-wider group-hover:text-[var(--color-gaming-accent)] transition-colors shrink-0",
                      hasBuild ? "text-emerald-300" : "text-gray-300"
                    )}
                  >
                    {t.hangarPage.details.viewSpecs}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Aircraft Detail Modal */}
      {activePlane && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
          <div
            className="absolute inset-0 bg-black/85 backdrop-blur-md"
            onClick={() => setActivePlane(null)}
          />
          <div
            className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#101627] border border-white/15 shadow-2xl"
            style={{ borderTop: `4px solid ${ROLE_COLORS[activePlane.role]}` }}
          >
            {/* Modal Header */}
            <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-[#101627]/95 backdrop-blur border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-black uppercase tracking-wider text-white shrink-0"
                  style={{
                    backgroundColor: `${ROLE_COLORS[activePlane.role]}33`,
                    border: `1px solid ${ROLE_COLORS[activePlane.role]}`,
                  }}
                >
                  <RoleIcon role={activePlane.role} className="w-4 h-4" />
                  {t.hangarPage.roles[ROLE_KEY_MAP[activePlane.role]]}
                </span>
                <span className="px-2 py-1 rounded-md text-xs font-black bg-white/5 border border-white/15 text-gray-200">
                  {t.hangarPage.details.hangarShort} {activePlane.hangarLevel}
                </span>
                <h2 className="text-lg sm:text-xl font-black text-white uppercase tracking-wide truncate">
                  {activePlane.displayName}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href={`/level-calculator?plane=${encodeURIComponent(activePlane.slug)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--color-gaming-accent)] hover:bg-[var(--color-gaming-accent-hover)] text-black text-xs font-black uppercase tracking-wider transition-colors"
                >
                  <Calculator className="w-4 h-4" />
                  <span>{t.hangarPage.details.openInCalculator}</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setActivePlane(null)}
                  className="p-2 rounded-lg bg-white/5 hover:bg-red-500 border border-white/10 text-gray-300 hover:text-white cursor-pointer transition-colors"
                  aria-label={t.hangarPage.details.close}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-5">
              {/* Hero Render + Description + Traits */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-5 relative h-48 rounded-xl bg-gradient-to-b from-[#0a0f1a] via-[#131c31] to-[#0a0f1a] border border-white/10 flex items-center justify-center p-3 overflow-hidden">
                  <div
                    className="absolute inset-0 opacity-25 blur-2xl pointer-events-none"
                    style={{
                      background: `radial-gradient(circle at 50% 55%, ${ROLE_COLORS[activePlane.role]}, transparent 70%)`,
                    }}
                  />
                  {activePlane.cardImage && (
                    <img
                      src={activePlane.cardImage}
                      alt={activePlane.displayName}
                      className="relative z-10 max-h-full max-w-full object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.8)]"
                    />
                  )}
                </div>

                <div className="md:col-span-7 space-y-3">
                  <p className="text-[15px] text-gray-200 leading-relaxed">
                    {activePlane.description[language] || activePlane.description.en}
                  </p>

                  {activePlane.traits.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                        {t.hangarPage.details.traitsTitle}
                      </p>
                      <div className="space-y-1.5">
                        {activePlane.traits.map((tid) => {
                          const tr = traitsMap.get(tid);
                          if (!tr) return null;
                          return (
                            <div
                              key={tid}
                              className="flex items-start gap-2.5 px-3 py-2 rounded-lg bg-cyan-500/10 border border-cyan-400/30"
                            >
                              {tr.icon && (
                                <img
                                  src={tr.icon}
                                  alt={tr.name}
                                  className="w-6 h-6 object-contain shrink-0 mt-0.5"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="text-sm font-extrabold text-cyan-200">
                                  {tr.name}
                                </p>
                                {tr.description && (
                                  <p className="text-[13px] text-gray-300 mt-0.5 leading-snug">
                                    {tr.description}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Flight Performance (8 stats) */}
              <div className="space-y-2">
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  {t.hangarPage.details.flightSpecs}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <StatMiniBar
                    icon={Heart}
                    label={t.hangarPage.stats.hp}
                    value={`${activePlane.baseStats.hp} HP`}
                    pct={(activePlane.baseStats.hp / maxStats.hp) * 100}
                    colorClass="text-emerald-400"
                    barColor="#34d399"
                  />
                  <StatMiniBar
                    icon={Gauge}
                    label={t.hangarPage.stats.abSpeed}
                    value={`${activePlane.baseStats.abSpeedKmh} km/h`}
                    pct={(activePlane.baseStats.abSpeedKmh / maxStats.abSpeedKmh) * 100}
                    colorClass="text-cyan-400"
                    barColor="#22d3ee"
                  />
                  <StatMiniBar
                    icon={Gauge}
                    label={t.hangarPage.stats.cruiseSpeed}
                    value={`${activePlane.baseStats.cruiseSpeedKmh} km/h`}
                    pct={(activePlane.baseStats.cruiseSpeedKmh / maxStats.cruiseSpeedKmh) * 100}
                    colorClass="text-sky-400"
                    barColor="#38bdf8"
                  />
                  <StatMiniBar
                    icon={Zap}
                    label={t.hangarPage.stats.accel}
                    value={`${activePlane.baseStats.abAccel} m/s²`}
                    pct={(activePlane.baseStats.abAccel / maxStats.abAccel) * 100}
                    colorClass="text-yellow-400"
                    barColor="#facc15"
                  />
                  <StatMiniBar
                    icon={RotateCw}
                    label={t.hangarPage.stats.turn}
                    value={`${activePlane.baseStats.turnRate}°/s`}
                    pct={(activePlane.baseStats.turnRate / maxStats.turnRate) * 100}
                    colorClass="text-violet-400"
                    barColor="#a78bfa"
                  />
                  <StatMiniBar
                    icon={Flame}
                    label={t.hangarPage.stats.fuel}
                    value={`${activePlane.baseStats.fuelSec}s`}
                    pct={(activePlane.baseStats.fuelSec / maxStats.fuelSec) * 100}
                    colorClass="text-amber-400"
                    barColor="#fbbf24"
                  />
                  <StatMiniBar
                    icon={Flame}
                    label={t.hangarPage.stats.fuelRegen}
                    value={`${activePlane.baseStats.fuelRegenSec}s`}
                    pct={(activePlane.baseStats.fuelRegenSec / maxStats.fuelRegenSec) * 100}
                    colorClass="text-orange-400"
                    barColor="#fb923c"
                  />
                  <StatMiniBar
                    icon={Radar}
                    label={t.hangarPage.stats.radar}
                    value={`${(activePlane.baseStats.radarRangeM / 1000).toFixed(1)} km`}
                    pct={(activePlane.baseStats.radarRangeM / maxStats.radarRangeM) * 100}
                    colorClass="text-teal-400"
                    barColor="#2dd4bf"
                  />
                </div>
              </div>

              {/* Abilities */}
              {(activePlane.activeAbility || activePlane.passiveAbility) && (
                <div className="space-y-2">
                  <h3 className="text-sm font-black uppercase tracking-wider text-white">
                    {t.hangarPage.details.abilitiesTitle}
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {activePlane.activeAbility && (
                      <AbilityCard
                        key={activePlane.activeAbility.id}
                        ability={activePlane.activeAbility}
                        variant="active"
                        language={language}
                        badgeLabel={t.hangarPage.details.activeAbility}
                        levelShort={t.hangarPage.details.levelShort}
                        maxLevelShort={t.hangarPage.details.maxLevelShort}
                      />
                    )}

                    {activePlane.passiveAbility && (
                      <AbilityCard
                        key={activePlane.passiveAbility.id}
                        ability={activePlane.passiveAbility}
                        variant="passive"
                        language={language}
                        badgeLabel={t.hangarPage.details.passiveAbility}
                        levelShort={t.hangarPage.details.levelShort}
                        maxLevelShort={t.hangarPage.details.maxLevelShort}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Fixed Mode-Aware Recommended Build (from user's curated tactical posters) */}
              {activePlane.recommendedBuilds && activePlane.recommendedBuilds.length > 0 && (
                <RecommendedBuildPanel
                  key={activePlane.id}
                  plane={activePlane}
                  language={language}
                  title={t.hangarPage.details.recommendedBuildTitle}
                  modsLabel={t.hangarPage.details.recommendedModsLabel}
                  levelAbbr={t.hangarPage.details.levelAbbr}
                  pathLabel={t.hangarPage.details.recommendedPathLabel}
                  hoverNodeHint={t.hangarPage.details.hoverNodeHint}
                  trackLabel={trackLabel}
                />
              )}

              {/* Weapons (in-game style rows) */}
              <div className="space-y-2">
                <h3 className="inline-flex items-center gap-1.5 text-sm font-black uppercase tracking-wider text-white">
                  <Crosshair className="w-4 h-4 text-rose-400" />
                  {t.hangarPage.details.weaponsTitle}
                </h3>
                <div className="rounded-xl bg-gradient-to-b from-[#0d1424] to-[#0a0f1b] border border-white/10 divide-y divide-white/5 overflow-hidden">
                  {activePlane.weapons.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-3 hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {w.icon ? (
                          <img
                            src={w.icon}
                            alt={w.name[language] || w.name.en}
                            className="w-24 sm:w-28 h-8 object-contain shrink-0 opacity-95 drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
                          />
                        ) : (
                          <span className="w-24 sm:w-28 h-8 shrink-0" />
                        )}
                        <span className="text-[15px] font-black italic uppercase tracking-wide text-white truncate">
                          {w.name[language] || w.name.en}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {w.guidanceIcon && (
                          <GuidanceGlyph
                            src={w.guidanceIcon}
                            weaponType={w.type}
                            alt={w.type}
                          />
                        )}
                        <span className="text-base font-black italic tabular-nums text-white min-w-[44px] text-right">
                          {w.infiniteAmmo ? "∞" : `x${w.ammo ?? w.count}`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
