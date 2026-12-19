"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import {
  Target,
  Settings2,
  Info,
  Search,
  ChevronDown,
  ChevronUp,
  Plane,
  AlertTriangle,
  CheckCircle2,
  Wallet,
  Table2,
  Zap,
  RotateCcw,
  GitBranch,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  FALLBACK_AIRCRAFT_LEVELS,
  FALLBACK_SYSTEM_LEVELS,
  ROLE_COLORS,
  SYSTEM_RESOURCE_META,
  fetchGameData,
  getMaxUnlockedSystemLevel,
  type AircraftRoleCode,
  type GameData,
  type SystemResourceKey,
} from "@/lib/game-data";

type CalcMode = "aircraft" | "quick";

interface SystemRowState {
  enabled: boolean;
  current: number;
  target: number;
  includeSecondBranch: boolean;
}

const ROLE_ORDER: AircraftRoleCode[] = ["LGT", "MED", "HVY", "INT", "ATK"];
const RESOURCE_ORDER: SystemResourceKey[] = [
  "airframe",
  "engine",
  "avionics",
  "cannon",
  "missile",
  "rocket",
];
const SECONDARY_LEVELS = [5, 6, 7, 8] as const;

const DEFAULT_QUICK_COUNTS: Record<SystemResourceKey, number> = {
  airframe: 1,
  engine: 1,
  avionics: 1,
  cannon: 1,
  missile: 1,
  rocket: 0,
};

function AircraftThumb({
  icon,
  alt,
  className = "w-9 h-6",
}: {
  icon: string | null;
  alt: string;
  className?: string;
}) {
  if (!icon) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded bg-white/5 text-gray-400 shrink-0",
          className
        )}
      >
        <Plane className="w-4 h-4" />
      </div>
    );
  }
  return (
    <img
      src={icon}
      alt={alt}
      className={cn("object-contain shrink-0", className)}
    />
  );
}

function HudCheck({
  checked,
  color = "accent",
  className,
}: {
  checked: boolean;
  color?: "accent" | "secondary";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all",
        checked
          ? color === "accent"
            ? "bg-[var(--color-gaming-accent)] border-[var(--color-gaming-accent)] text-black shadow-[0_0_8px_rgba(0,229,255,0.4)]"
            : "bg-[var(--color-gaming-secondary)] border-[var(--color-gaming-secondary)] text-white shadow-[0_0_8px_rgba(255,51,102,0.4)]"
          : "bg-black/60 border-white/25 text-transparent",
        className
      )}
      aria-hidden="true"
    >
      <Check className="w-3.5 h-3.5 stroke-[3]" />
    </span>
  );
}

export function LevelCalculatorClient() {
  const { t, language } = useLanguage();
  const [gameData, setGameData] = useState<GameData | null>(null);
  const [mode, setMode] = useState<CalcMode>("aircraft");

  // Master include toggles
  const [includePlane, setIncludePlane] = useState<boolean>(true);
  const [includeSystems, setIncludeSystems] = useState<boolean>(true);

  // Aircraft level state
  const [currentLevel, setCurrentLevel] = useState<number>(1);
  const [targetLevel, setTargetLevel] = useState<number>(20);

  // Selected aircraft (defaults to F-22 once loaded)
  const [selectedAircraftId, setSelectedAircraftId] = useState<string>("aircraft:f22");
  const [pickerOpen, setPickerOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [roleFilter, setRoleFilter] = useState<AircraftRoleCode | "ALL">("ALL");
  const pickerRef = useRef<HTMLDivElement | null>(null);

  // Per-system state for "Por Avión" mode (keyed by track id)
  const [systemRows, setSystemRows] = useState<Record<string, SystemRowState>>({});

  // Quick mode state: named system counts (0 = unchecked, 1 = checked, 2 = ×2 for cannon/missile)
  const [quickCounts, setQuickCounts] =
    useState<Record<SystemResourceKey, number>>(DEFAULT_QUICK_COUNTS);
  const [quickCurrent, setQuickCurrent] = useState<number>(0);
  const [quickTarget, setQuickTarget] = useState<number>(8);
  const [quickSecLevels, setQuickSecLevels] = useState<number[]>([]);

  // Collapsible tools (closed by default to keep layout compact)
  const [showInventory, setShowInventory] = useState<boolean>(false);
  const [ownedSilver, setOwnedSilver] = useState<string>("");
  const [ownedPlaneParts, setOwnedPlaneParts] = useState<string>("");
  const [ownedSystemParts, setOwnedSystemParts] = useState<string>("");
  const [ownedAdvParts, setOwnedAdvParts] = useState<string>("");
  const [showReferenceTable, setShowReferenceTable] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    fetchGameData().then((data) => {
      if (!active || !data) return;
      setGameData(data);
      const params = new URLSearchParams(window.location.search);
      const requested = params.get("plane")?.trim().toLowerCase();
      const matched = requested
        ? data.aircraft.find(
            (a) =>
              a.slug.toLowerCase() === requested ||
              a.id.toLowerCase() === requested
          )
        : undefined;
      const preferred =
        matched ||
        data.aircraft.find((a) => a.id === "aircraft:f22") ||
        data.aircraft[data.aircraft.length - 1] ||
        data.aircraft[0];
      if (preferred) {
        setSelectedAircraftId(preferred.id);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Close aircraft picker on outside click or Escape
  useEffect(() => {
    if (!pickerOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPickerOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [pickerOpen]);

  const aircraftLevels = gameData?.upgradeCosts.aircraftLevels ?? FALLBACK_AIRCRAFT_LEVELS;
  const systemLevels = gameData?.upgradeCosts.systemLevels ?? FALLBACK_SYSTEM_LEVELS;
  const trackTypesMeta = gameData?.upgradeCosts.systemTrackTypes ?? {};
  const resourcesMeta = gameData?.resources;

  const selectedAircraft = useMemo(() => {
    if (!gameData?.aircraft.length) return null;
    return (
      gameData.aircraft.find((a) => a.id === selectedAircraftId) || gameData.aircraft[0]
    );
  }, [gameData, selectedAircraftId]);

  const filteredAircraft = useMemo(() => {
    if (!gameData?.aircraft.length) return [];
    const q = searchQuery.trim().toLowerCase();
    return gameData.aircraft.filter((a) => {
      if (roleFilter !== "ALL" && a.role !== roleFilter) return false;
      if (!q) return true;
      const hangarToken = `h${a.hangarLevel}`;
      return (
        a.displayName.toLowerCase().includes(q) ||
        a.designation.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        hangarToken.includes(q)
      );
    });
  }, [gameData, searchQuery, roleFilter]);

  const getRowState = (trackId: string): SystemRowState => {
    return (
      systemRows[trackId] ?? {
        enabled: true,
        current: 0,
        target: 0,
        includeSecondBranch: false,
      }
    );
  };

  const updateRowState = (trackId: string, patch: Partial<SystemRowState>) => {
    setSystemRows((prev) => {
      const base = prev[trackId] ?? {
        enabled: true,
        current: 0,
        target: 0,
        includeSecondBranch: false,
      };
      const next = { ...base, ...patch };
      if (next.target < next.current) next.target = next.current;
      if (next.target < 5) next.includeSecondBranch = false;
      return { ...prev, [trackId]: next };
    });
  };

  const applyBulkToSystems = (targetFn: (reqLevels: number[]) => number) => {
    if (!selectedAircraft) return;
    setSystemRows((prev) => {
      const next = { ...prev };
      for (const sys of selectedAircraft.systems) {
        const prevRow = prev[sys.id] ?? {
          enabled: true,
          current: 0,
          target: 0,
          includeSecondBranch: false,
        };
        const newTarget = targetFn(sys.requiredAircraftLevels);
        const newCurrent = Math.min(prevRow.current, newTarget);
        next[sys.id] = {
          enabled: true,
          current: newCurrent,
          target: newTarget,
          includeSecondBranch: newTarget >= 5 ? prevRow.includeSecondBranch : false,
        };
      }
      return next;
    });
  };

  const handlePlaneCurrentChange = (val: number) => {
    setCurrentLevel(val);
    if (targetLevel < val) setTargetLevel(val);
  };

  const handlePlaneTargetChange = (val: number) => {
    setTargetLevel(val);
    if (currentLevel > val) setCurrentLevel(val);
  };

  const handleQuickCurrentChange = (val: number) => {
    setQuickCurrent(val);
    if (quickTarget < val) setQuickTarget(val);
  };

  const handleQuickTargetChange = (val: number) => {
    setQuickTarget(val);
    if (quickCurrent > val) setQuickCurrent(val);
    if (val < 5) setQuickSecLevels([]);
  };

  const toggleQuickSystem = (key: SystemResourceKey) => {
    setQuickCounts((prev) => ({
      ...prev,
      [key]: prev[key] > 0 ? 0 : 1,
    }));
  };

  const cycleQuickCount = (key: SystemResourceKey) => {
    setQuickCounts((prev) => ({
      ...prev,
      [key]: prev[key] === 1 ? 2 : 1,
    }));
  };

  const toggleQuickSecLevel = (lvl: number) => {
    setQuickSecLevels((prev) =>
      prev.includes(lvl) ? prev.filter((x) => x !== lvl) : [...prev, lvl].sort()
    );
  };

  const toggleAllQuickSec = () => {
    if (quickTarget < 5) return;
    const validLevels = SECONDARY_LEVELS.filter((lvl) => lvl <= quickTarget);
    const allSelected = validLevels.every((lvl) => quickSecLevels.includes(lvl));
    setQuickSecLevels(allSelected ? [] : [...validLevels]);
  };

  const activeQuickSystemCount = useMemo(
    () => RESOURCE_ORDER.reduce((sum, key) => sum + quickCounts[key], 0),
    [quickCounts]
  );

  // Per-system extra cost from selected 2nd-option levels (for Quick mode live badge)
  const quickSecCostPerSystem = useMemo(() => {
    if (quickTarget < 5 || quickSecLevels.length === 0) {
      return { parts: 0, silver: 0 };
    }
    let parts = 0;
    let silver = 0;
    for (const s of systemLevels) {
      if (s.hasSecondaryBranch && s.to <= quickTarget && quickSecLevels.includes(s.to)) {
        parts += s.secondaryParts;
        silver += s.secondarySilver;
      }
    }
    return { parts, silver };
  }, [systemLevels, quickTarget, quickSecLevels]);

  const effectiveMode: CalcMode = mode === "aircraft" && gameData ? "aircraft" : "quick";

  // Aircraft upgrade cost & stat gains
  const planeSummary = useMemo(() => {
    if (!includePlane) {
      return { parts: 0, silver: 0, hpPct: 0, dmgPct: 0, hpFrom: 0, hpTo: 0 };
    }
    const steps = aircraftLevels.filter(
      (s) => s.from >= currentLevel && s.to <= targetLevel
    );
    const parts = steps.reduce((sum, s) => sum + s.parts, 0);
    const silver = steps.reduce((sum, s) => sum + s.silver, 0);
    const hpPct = Number(steps.reduce((sum, s) => sum + s.hpPct, 0).toFixed(1));
    const dmgPct = Number(steps.reduce((sum, s) => sum + s.damagePct, 0).toFixed(1));

    const cumHpPctAt = (lvl: number) =>
      aircraftLevels
        .filter((s) => s.to <= lvl)
        .reduce((sum, s) => sum + s.hpPct, 0);

    const baseHp = selectedAircraft?.baseStats.hp ?? 0;
    const hpFrom = baseHp > 0 ? Math.round(baseHp * (1 + cumHpPctAt(currentLevel) / 100)) : 0;
    const hpTo = baseHp > 0 ? Math.round(baseHp * (1 + cumHpPctAt(targetLevel) / 100)) : 0;

    return { parts, silver, hpPct, dmgPct, hpFrom, hpTo };
  }, [includePlane, aircraftLevels, currentLevel, targetLevel, selectedAircraft]);

  // Helper to get secondary branch steps included for an aircraft-mode row
  const getRowSecondarySteps = (row: SystemRowState) => {
    if (row.target < 5) return [];
    const minLvl = row.current === row.target ? 5 : Math.max(5, row.current + 1);
    return systemLevels.filter(
      (s) => s.hasSecondaryBranch && s.to >= minLvl && s.to <= row.target
    );
  };

  // Systems upgrade cost & breakdown (unified for both modes)
  const systemsSummary = useMemo(() => {
    let silver = 0;
    let totalParts = 0;
    let cores = 0;
    let maxRequiredPlaneLevel = 1;
    const byResource: Partial<Record<SystemResourceKey, { parts: number; count: number }>> = {};

    if (!includeSystems) {
      return { silver, totalParts, cores, byResource, maxRequiredPlaneLevel };
    }

    if (effectiveMode === "aircraft" && selectedAircraft) {
      for (const sys of selectedAircraft.systems) {
        const row = getRowState(sys.id);
        if (!row.enabled) continue;

        if (row.target > 0) {
          const reqLvl = sys.requiredAircraftLevels[row.target - 1] ?? 1;
          if (reqLvl > maxRequiredPlaneLevel) maxRequiredPlaneLevel = reqLvl;
        }
        const steps = systemLevels.filter(
          (s) => s.from >= row.current && s.to <= row.target
        );
        let sysParts = 0;
        let sysSilver = 0;
        let sysCores = 0;
        for (const s of steps) {
          sysParts += s.parts;
          sysSilver += s.silver;
          sysCores += s.cores;
        }
        if (row.includeSecondBranch) {
          for (const s of getRowSecondarySteps(row)) {
            sysParts += s.secondaryParts;
            sysSilver += s.secondarySilver;
            sysCores += s.secondaryCores;
          }
        }
        totalParts += sysParts;
        silver += sysSilver;
        cores += sysCores;

        const prevEntry = byResource[sys.resourceKey] ?? { parts: 0, count: 0 };
        byResource[sys.resourceKey] = {
          parts: prevEntry.parts + sysParts,
          count: prevEntry.count + 1,
        };
      }
    } else {
      const steps = systemLevels.filter(
        (s) => s.from >= quickCurrent && s.to <= quickTarget
      );
      let perSysParts = 0;
      let perSysSilver = 0;
      let perSysCores = 0;
      for (const s of steps) {
        perSysParts += s.parts;
        perSysSilver += s.silver;
        perSysCores += s.cores;
      }
      if (quickTarget >= 5 && quickSecLevels.length > 0) {
        for (const s of systemLevels) {
          if (
            s.hasSecondaryBranch &&
            s.to <= quickTarget &&
            quickSecLevels.includes(s.to)
          ) {
            perSysParts += s.secondaryParts;
            perSysSilver += s.secondarySilver;
            perSysCores += s.secondaryCores;
          }
        }
      }

      for (const key of RESOURCE_ORDER) {
        const cnt = quickCounts[key];
        if (cnt <= 0) continue;
        const entryParts = perSysParts * cnt;
        totalParts += entryParts;
        silver += perSysSilver * cnt;
        cores += perSysCores * cnt;
        byResource[key] = { parts: entryParts, count: cnt };
      }
    }

    return {
      silver,
      totalParts,
      cores,
      byResource,
      maxRequiredPlaneLevel,
    };
  }, [
    includeSystems,
    effectiveMode,
    selectedAircraft,
    systemRows,
    systemLevels,
    quickCounts,
    quickCurrent,
    quickTarget,
    quickSecLevels,
  ]);

  const totalSilver = planeSummary.silver + systemsSummary.silver;
  const planeLevelShortfall =
    effectiveMode === "aircraft" &&
    includeSystems &&
    systemsSummary.maxRequiredPlaneLevel > targetLevel;

  const parseOwned = (raw: string) => {
    const n = Number(raw.replace(/[^0-9]/g, ""));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  const missingSilver = Math.max(0, totalSilver - parseOwned(ownedSilver));
  const missingPlaneParts = Math.max(0, planeSummary.parts - parseOwned(ownedPlaneParts));
  const missingSystemParts = Math.max(0, systemsSummary.totalParts - parseOwned(ownedSystemParts));
  const missingAdvParts = Math.max(0, systemsSummary.cores - parseOwned(ownedAdvParts));

  const formatNum = (n: number) => n.toLocaleString(language === "es" ? "es-CL" : "en-US");

  const resourceName = (key: SystemResourceKey) =>
    resourcesMeta?.[key]?.name[language] || SYSTEM_RESOURCE_META[key].short[language];

  const resourceShort = (key: SystemResourceKey) =>
    SYSTEM_RESOURCE_META[key].short[language];

  const resourceIcon = (key: SystemResourceKey) =>
    resourcesMeta?.[key]?.icon || SYSTEM_RESOURCE_META[key].icon;

  const fusionCoresIcon =
    resourcesMeta?.fusionCores?.icon || "/assets/images/parts/fusionCores.png";

  const trackLabel = (type: string) =>
    trackTypesMeta[type]?.label[language] || type;

  const hasBreakdownEntries = RESOURCE_ORDER.some((k) => systemsSummary.byResource[k]);

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 md:px-8 space-y-4 text-[15px]">
      {/* Compact Header Bar */}
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-white/10 pb-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-[var(--color-gaming-accent)] to-[#00ff9d]">
              {t.levelCalculator.title}
            </h1>
            {gameData?.meta.bundleVersion && (
              <span className="px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider rounded-full bg-white/5 border border-white/10 text-gray-300">
                {t.levelCalculator.patchLabel} v{gameData.meta.bundleVersion}
              </span>
            )}
          </div>
          <p className="text-[15px] text-gray-400">
            {t.levelCalculator.subtitle}
          </p>
        </div>

        {/* Mode Segmented Switch */}
        <div className="inline-flex p-1 rounded-xl bg-black/50 border border-white/10 self-start md:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setMode("aircraft")}
            className={cn(
              "flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[13px] font-extrabold uppercase tracking-wider transition-all cursor-pointer",
              mode === "aircraft"
                ? "bg-[var(--color-gaming-accent)] text-black shadow-[0_0_12px_rgba(0,229,255,0.3)]"
                : "text-gray-300 hover:text-white"
            )}
          >
            <Plane className="w-4 h-4" />
            {t.levelCalculator.byAircraftMode}
          </button>
          <button
            type="button"
            onClick={() => setMode("quick")}
            className={cn(
              "flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[13px] font-extrabold uppercase tracking-wider transition-all cursor-pointer",
              mode === "quick"
                ? "bg-[var(--color-gaming-secondary)] text-white shadow-[0_0_12px_rgba(255,51,102,0.3)]"
                : "text-gray-300 hover:text-white"
            )}
          >
            <Zap className="w-4 h-4" />
            {t.levelCalculator.quickMode}
          </button>
        </div>
      </header>

      {/* Main 2-Column Compact HUD Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Controls (Aircraft Level + Systems) */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          {/* PANEL 1: NIVEL DEL AVIÓN */}
          <section
            className={cn(
              "glass-panel @container rounded-xl p-4 space-y-3 relative",
              pickerOpen ? "z-30" : "z-10"
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIncludePlane((v) => !v)}
                className="flex items-center gap-2.5 cursor-pointer group"
                title={t.levelCalculator.includePlaneUpgrade}
              >
                <HudCheck checked={includePlane} color="accent" />
                <Target
                  className={cn(
                    "w-5 h-5 shrink-0 transition-opacity",
                    includePlane ? "text-[var(--color-gaming-accent)]" : "text-gray-500"
                  )}
                />
                <h2
                  className={cn(
                    "text-base font-black uppercase tracking-wider transition-colors",
                    includePlane ? "text-white" : "text-gray-500 group-hover:text-gray-300"
                  )}
                >
                  {t.levelCalculator.planeSectionTitle}
                </h2>
              </button>

              {/* Quick target presets */}
              <div
                className={cn(
                  "flex items-center gap-1.5 transition-opacity",
                  !includePlane && "opacity-40 pointer-events-none"
                )}
              >
                {[8, 16, 20].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      setTargetLevel(lvl);
                      if (currentLevel > lvl) setCurrentLevel(1);
                    }}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-[13px] font-bold uppercase tracking-wider border transition-colors cursor-pointer",
                      targetLevel === lvl
                        ? "bg-[var(--color-gaming-accent)]/20 border-[var(--color-gaming-accent)] text-[var(--color-gaming-accent)]"
                        : "bg-white/5 border-white/10 text-gray-300 hover:text-white hover:border-white/25"
                    )}
                  >
                    {t.levelCalculator.toLevel} {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 @[560px]:grid-cols-12 gap-2.5 items-end">
              {/* Aircraft Picker (stays interactive even when includePlane is unchecked) */}
              {effectiveMode === "aircraft" && selectedAircraft && (
                <div className="col-span-2 @[560px]:col-span-6 relative" ref={pickerRef}>
                  <label className="block text-[13px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                    {t.levelCalculator.selectAircraft}
                  </label>
                  <button
                    type="button"
                    onClick={() => setPickerOpen((o) => !o)}
                    className="w-full flex items-center justify-between gap-2 bg-black/60 border border-white/15 hover:border-[var(--color-gaming-accent)]/70 rounded-lg px-3 py-2 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AircraftThumb
                        icon={selectedAircraft.icon}
                        alt={selectedAircraft.displayName}
                        className="w-10 h-7"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[15px] font-black text-white truncate">
                            {selectedAircraft.displayName}
                          </span>
                          <span
                            className="px-1.5 py-0.5 rounded text-xs font-black uppercase text-white shrink-0 leading-none"
                            style={{ backgroundColor: ROLE_COLORS[selectedAircraft.role] }}
                          >
                            {selectedAircraft.role}
                          </span>
                        </div>
                        <p className="text-[13px] text-gray-400 font-semibold leading-tight">
                          {t.levelCalculator.hangarShort}
                          {selectedAircraft.hangarLevel} · {selectedAircraft.systems.length}{" "}
                          {t.levelCalculator.systemsCountLabel} · HP {selectedAircraft.baseStats.hp}
                        </p>
                      </div>
                    </div>
                    <ChevronDown
                      className={cn(
                        "w-4 h-4 text-gray-400 shrink-0 transition-transform",
                        pickerOpen && "rotate-180"
                      )}
                    />
                  </button>

                  {pickerOpen && (
                    <div className="absolute left-0 right-0 mt-1.5 bg-[#0f1424] border border-[var(--color-gaming-accent)]/40 rounded-xl shadow-2xl overflow-hidden z-50">
                      <div className="p-2.5 border-b border-white/10 space-y-2">
                        <div className="relative">
                          <Search className="w-4 h-4 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            autoFocus
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={t.levelCalculator.searchAircraftPlaceholder}
                            className="w-full bg-black/60 border border-white/10 rounded-lg pl-9 pr-3 py-1.5 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-[var(--color-gaming-accent)]"
                          />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRoleFilter("ALL")}
                            className={cn(
                              "px-2.5 py-0.5 rounded text-xs font-bold uppercase cursor-pointer transition-colors",
                              roleFilter === "ALL"
                                ? "bg-white text-black"
                                : "bg-white/5 text-gray-300 hover:text-white"
                            )}
                          >
                            {t.levelCalculator.allRoles}
                          </button>
                          {ROLE_ORDER.map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => setRoleFilter(r)}
                              className={cn(
                                "px-2.5 py-0.5 rounded text-xs font-bold uppercase cursor-pointer transition-all",
                                roleFilter === r
                                  ? "text-white ring-1 ring-white/80"
                                  : "text-gray-200 opacity-80 hover:opacity-100"
                              )}
                              style={{
                                backgroundColor:
                                  roleFilter === r ? ROLE_COLORS[r] : `${ROLE_COLORS[r]}40`,
                              }}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="max-h-72 overflow-y-auto divide-y divide-white/5">
                        {filteredAircraft.length === 0 ? (
                          <p className="p-3 text-sm text-gray-400 text-center">
                            {t.levelCalculator.noAircraftFound}
                          </p>
                        ) : (
                          filteredAircraft.map((plane) => {
                            const isSelected = plane.id === selectedAircraft.id;
                            return (
                              <button
                                key={plane.id}
                                type="button"
                                onClick={() => {
                                  setSelectedAircraftId(plane.id);
                                  setPickerOpen(false);
                                  setSearchQuery("");
                                }}
                                className={cn(
                                  "w-full flex items-center justify-between gap-2 px-3 py-2 text-left transition-colors cursor-pointer",
                                  isSelected
                                    ? "bg-[var(--color-gaming-accent)]/15"
                                    : "hover:bg-white/5"
                                )}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <AircraftThumb
                                    icon={plane.icon}
                                    alt={plane.displayName}
                                    className="w-9 h-6"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-[15px] font-bold text-white truncate">
                                      {plane.displayName}
                                    </p>
                                    <p className="text-[13px] text-gray-400 leading-tight">
                                      {t.levelCalculator.hangarShort}
                                      {plane.hangarLevel} · {plane.systems.length}{" "}
                                      {t.levelCalculator.systemsCountLabel}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className="px-2 py-0.5 rounded text-xs font-black uppercase text-white shrink-0"
                                  style={{ backgroundColor: ROLE_COLORS[plane.role] }}
                                >
                                  {plane.role}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Current Level Select */}
              <div
                className={cn(
                  effectiveMode === "aircraft"
                    ? "col-span-1 @[560px]:col-span-3"
                    : "col-span-1 @[560px]:col-span-6",
                  "transition-opacity",
                  !includePlane && "opacity-45 pointer-events-none"
                )}
              >
                <label className="block text-[13px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                  {t.levelCalculator.currentLevel}
                </label>
                <select
                  value={currentLevel}
                  onChange={(e) => handlePlaneCurrentChange(Number(e.target.value))}
                  className="w-full bg-black/60 border border-white/15 rounded-lg px-3 py-2 text-[15px] font-black text-white focus:outline-none focus:border-[var(--color-gaming-accent)]"
                >
                  {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {t.levelCalculator.levelOption} {n}
                    </option>
                  ))}
                </select>
              </div>

              {/* Target Level Select */}
              <div
                className={cn(
                  effectiveMode === "aircraft"
                    ? "col-span-1 @[560px]:col-span-3"
                    : "col-span-1 @[560px]:col-span-6",
                  "transition-opacity",
                  !includePlane && "opacity-45 pointer-events-none"
                )}
              >
                <label className="block text-[13px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                  {t.levelCalculator.targetLevel}
                </label>
                <select
                  value={targetLevel}
                  onChange={(e) => handlePlaneTargetChange(Number(e.target.value))}
                  className="w-full bg-black/60 border border-[var(--color-gaming-accent)]/40 rounded-lg px-3 py-2 text-[15px] font-black text-[var(--color-gaming-accent)] focus:outline-none focus:border-[var(--color-gaming-accent)]"
                >
                  {Array.from({ length: 21 - currentLevel }, (_, i) => i + currentLevel).map(
                    (n) => (
                      <option key={n} value={n}>
                        {t.levelCalculator.levelOption} {n}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            {/* Compact Telemetry Footer: Subtotal + Stat Gains */}
            <div
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/10 text-sm transition-opacity",
                !includePlane && "opacity-40"
              )}
            >
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-1.5 text-gray-300">
                  <img
                    src="/assets/images/pieces.png"
                    alt={t.levelCalculator.aircraftParts}
                    className="w-5 h-5 object-contain"
                  />
                  <span className="font-bold text-white tabular-nums">
                    {formatNum(planeSummary.parts)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-gray-300">
                  <img
                    src="/assets/images/silver.png"
                    alt={t.levelCalculator.silver}
                    className="w-5 h-5 object-contain"
                  />
                  <span className="font-bold text-white tabular-nums">
                    {formatNum(planeSummary.silver)}
                  </span>
                </div>
              </div>

              {(planeSummary.hpPct > 0 || planeSummary.dmgPct > 0) && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                    {t.levelCalculator.statGainsLabel}:
                  </span>
                  {planeSummary.hpPct > 0 && (
                    <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold text-[13px]">
                      {t.levelCalculator.hpGain} +{planeSummary.hpPct}%
                      {effectiveMode === "aircraft" && selectedAircraft && (
                        <span className="text-emerald-200/85 font-normal ml-1">
                          ({planeSummary.hpFrom} → {planeSummary.hpTo})
                        </span>
                      )}
                    </span>
                  )}
                  {planeSummary.dmgPct > 0 && (
                    <span className="px-2.5 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/30 text-rose-300 font-bold text-[13px]">
                      {t.levelCalculator.damageGain} +{planeSummary.dmgPct}%
                    </span>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* PANEL 2: SISTEMAS DEL AVIÓN */}
          <section className="glass-panel @container rounded-xl p-4 space-y-3 relative z-20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIncludeSystems((v) => !v)}
                className="flex items-center gap-2.5 cursor-pointer group"
                title={t.levelCalculator.includeSystemsUpgrade}
              >
                <HudCheck checked={includeSystems} color="secondary" />
                <Settings2
                  className={cn(
                    "w-5 h-5 shrink-0 transition-opacity",
                    includeSystems ? "text-[var(--color-gaming-secondary)]" : "text-gray-500"
                  )}
                />
                <h2
                  className={cn(
                    "text-base font-black uppercase tracking-wider transition-colors",
                    includeSystems ? "text-white" : "text-gray-500 group-hover:text-gray-300"
                  )}
                >
                  {t.levelCalculator.systemsSectionTitle}
                </h2>
                {effectiveMode === "aircraft" && selectedAircraft ? (
                  <span className="text-sm font-bold text-gray-400">
                    ({selectedAircraft.systems.filter((s) => getRowState(s.id).enabled).length}/
                    {selectedAircraft.systems.length})
                  </span>
                ) : (
                  <span className="text-sm font-bold text-gray-400">
                    ({activeQuickSystemCount} {t.levelCalculator.selectedCountLabel})
                  </span>
                )}
              </button>

              {effectiveMode === "aircraft" && selectedAircraft && (
                <div
                  className={cn(
                    "flex flex-wrap items-center gap-1.5 transition-opacity",
                    !includeSystems && "opacity-40 pointer-events-none"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => applyBulkToSystems(() => 0)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-white/5 border border-white/10 text-gray-300 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t.levelCalculator.allToPrefix} 0
                  </button>
                  <button
                    type="button"
                    onClick={() => applyBulkToSystems(() => 4)}
                    className="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-white/5 border border-white/10 text-gray-300 hover:text-white cursor-pointer"
                  >
                    {t.levelCalculator.allToPrefix} 4
                  </button>
                  <button
                    type="button"
                    onClick={() => applyBulkToSystems(() => 8)}
                    className="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-white/5 border border-white/10 text-gray-300 hover:text-white cursor-pointer"
                  >
                    {t.levelCalculator.allToPrefix} 8
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      applyBulkToSystems((reqs) =>
                        getMaxUnlockedSystemLevel(reqs, targetLevel)
                      )
                    }
                    className="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-[var(--color-gaming-secondary)]/20 border border-[var(--color-gaming-secondary)]/50 text-[#ff85a2] hover:bg-[var(--color-gaming-secondary)]/30 cursor-pointer"
                  >
                    {t.levelCalculator.maxAllowed} ({targetLevel})
                  </button>
                </div>
              )}
            </div>

            <div
              className={cn(
                "space-y-3 transition-opacity",
                !includeSystems && "opacity-40 pointer-events-none"
              )}
            >
              {effectiveMode === "aircraft" && selectedAircraft ? (
                <>
                  {/* Slim validation warning strip when a system requires a higher plane level */}
                  {planeLevelShortfall && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/35 text-sm">
                      <div className="flex items-center gap-2 text-amber-300 font-semibold">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          {t.levelCalculator.planeLevelWarning.replace(
                            "{level}",
                            String(systemsSummary.maxRequiredPlaneLevel)
                          )}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIncludePlane(true);
                          setTargetLevel(systemsSummary.maxRequiredPlaneLevel);
                        }}
                        className="px-3 py-1 rounded-md bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/50 text-amber-200 font-extrabold text-xs uppercase tracking-wider cursor-pointer transition-colors"
                      >
                        {t.levelCalculator.adjustPlaneLevel.replace(
                          "{level}",
                          String(systemsSummary.maxRequiredPlaneLevel)
                        )}
                      </button>
                    </div>
                  )}

                  {/* Real subsystems list with per-row checkbox and official icons */}
                  <div className="divide-y divide-white/5 border border-white/10 rounded-xl bg-black/30 overflow-hidden">
                    {selectedAircraft.systems.map((sys) => {
                      const row = getRowState(sys.id);
                      const resMeta = SYSTEM_RESOURCE_META[sys.resourceKey];
                      const iconSrc = resourceIcon(sys.resourceKey);
                      const subName = sys.subName[language];
                      const reqLvl =
                        row.target > 0 ? sys.requiredAircraftLevels[row.target - 1] ?? 1 : 0;
                      const exceedsPlane = row.enabled && reqLvl > targetLevel;
                      const secSteps = getRowSecondarySteps(row);
                      const canToggleSec = row.enabled && secSteps.length > 0;
                      const secLabel =
                        secSteps.length === 1
                          ? `(${secSteps[0].to})`
                          : secSteps.length > 1
                          ? `(${secSteps[0].to}–${secSteps[secSteps.length - 1].to})`
                          : "";

                      return (
                        <div
                          key={sys.id}
                          className={cn(
                            "flex flex-col @[660px]:flex-row @[660px]:items-center @[660px]:justify-between gap-2.5 px-3 py-2.5 transition-all",
                            row.enabled
                              ? "hover:bg-white/[0.03]"
                              : "opacity-45 bg-black/20"
                          )}
                        >
                          {/* Row Checkbox + System Identity */}
                          <button
                            type="button"
                            onClick={() =>
                              updateRowState(sys.id, { enabled: !row.enabled })
                            }
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <HudCheck checked={row.enabled} color="secondary" />
                            <span
                              className="w-1 h-8 rounded-full shrink-0"
                              style={{ backgroundColor: resMeta.color }}
                            />
                            <img
                              src={iconSrc}
                              alt={resourceName(sys.resourceKey)}
                              className="w-8 h-8 object-contain shrink-0 drop-shadow"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[15px] font-extrabold text-white leading-tight">
                                  {trackLabel(sys.type)}
                                </span>
                                <span
                                  className="px-1.5 py-0.5 rounded text-xs font-bold uppercase tracking-wide border leading-none whitespace-nowrap shrink-0"
                                  style={{
                                    color: resMeta.color,
                                    borderColor: `${resMeta.color}44`,
                                    backgroundColor: `${resMeta.color}14`,
                                  }}
                                >
                                  {resourceShort(sys.resourceKey)}
                                </span>
                              </div>
                              {subName && (
                                <p className="text-[13px] text-gray-400 truncate leading-tight mt-0.5">
                                  {subName}
                                </p>
                              )}
                            </div>
                          </button>

                          {/* Compact controls */}
                          <div
                            className={cn(
                              "flex flex-wrap items-center justify-between @[660px]:justify-end gap-2 pl-7 @[660px]:pl-0 shrink-0",
                              !row.enabled && "pointer-events-none"
                            )}
                          >
                            <div className="flex items-center gap-1.5 shrink-0">
                              <select
                                aria-label={`${trackLabel(sys.type)} ${t.levelCalculator.currentLevel}`}
                                value={row.current}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  updateRowState(sys.id, {
                                    current: val,
                                    target: Math.max(val, row.target),
                                  });
                                }}
                                className="bg-black/70 border border-white/15 rounded-md px-2 py-1 text-sm font-bold text-gray-200 focus:outline-none focus:border-[var(--color-gaming-secondary)]"
                              >
                                {Array.from({ length: 9 }, (_, i) => i).map((n) => (
                                  <option key={n} value={n}>
                                    Nv. {n}
                                  </option>
                                ))}
                              </select>

                              <span className="text-gray-500 text-sm font-bold">→</span>

                              <select
                                aria-label={`${trackLabel(sys.type)} ${t.levelCalculator.targetLevel}`}
                                value={row.target}
                                onChange={(e) =>
                                  updateRowState(sys.id, { target: Number(e.target.value) })
                                }
                                className="bg-black/70 border border-[var(--color-gaming-secondary)]/40 rounded-md px-2 py-1 text-sm font-black text-[#ff85a2] focus:outline-none focus:border-[var(--color-gaming-secondary)]"
                              >
                                {Array.from(
                                  { length: 9 - row.current },
                                  (_, i) => i + row.current
                                ).map((n) => (
                                  <option key={n} value={n}>
                                    Nv. {n}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {/* Required plane level badge */}
                              {reqLvl > 0 && (
                                <span
                                  className={cn(
                                    "px-2 py-1 rounded-md text-xs font-bold border whitespace-nowrap text-center",
                                    exceedsPlane
                                      ? "bg-amber-500/20 border-amber-400/60 text-amber-300"
                                      : "bg-white/5 border-white/10 text-gray-300"
                                  )}
                                >
                                  {t.levelCalculator.reqPlaneLevel} {reqLvl}
                                </span>
                              )}

                              {/* Secondary option toggle (Lvl 5-8) */}
                              <button
                                type="button"
                                disabled={!canToggleSec}
                                onClick={() =>
                                  updateRowState(sys.id, {
                                    includeSecondBranch: !row.includeSecondBranch,
                                  })
                                }
                                title={t.levelCalculator.secondBranchTooltip}
                                className={cn(
                                  "inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-extrabold uppercase tracking-wider border transition-colors whitespace-nowrap min-w-[112px] justify-center",
                                  !canToggleSec
                                    ? "bg-white/[0.02] border-white/5 text-gray-600 cursor-not-allowed"
                                    : row.includeSecondBranch
                                    ? "bg-[var(--color-gaming-secondary)]/25 border-[var(--color-gaming-secondary)] text-white cursor-pointer"
                                    : "bg-white/5 border-white/15 text-gray-300 hover:border-white/30 cursor-pointer"
                                )}
                              >
                                <GitBranch className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {t.levelCalculator.secondOptionShort}{" "}
                                  {row.includeSecondBranch && secLabel ? secLabel : ""}
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                /* INTUITIVE QUICK MODE: Named visual system checkboxes + level pills */
                <div className="space-y-3">
                  {/* Step 1: Visual System Checkbox Grid */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13px] font-bold uppercase tracking-wider text-gray-300">
                          {t.levelCalculator.selectSystemsLabel}
                        </span>
                        <span className="text-xs text-gray-500 hidden sm:inline">
                          · {t.levelCalculator.twoWeaponsHint}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setQuickCounts({
                              airframe: 1,
                              engine: 1,
                              avionics: 1,
                              cannon: 1,
                              missile: 1,
                              rocket: 1,
                            })
                          }
                          className="px-2.5 py-0.5 rounded-md text-xs font-bold uppercase bg-white/5 border border-white/10 text-gray-300 hover:text-white cursor-pointer"
                        >
                          {t.levelCalculator.selectAll}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setQuickCounts({
                              airframe: 0,
                              engine: 0,
                              avionics: 0,
                              cannon: 0,
                              missile: 0,
                              rocket: 0,
                            })
                          }
                          className="px-2.5 py-0.5 rounded-md text-xs font-bold uppercase bg-white/5 border border-white/10 text-gray-400 hover:text-white cursor-pointer"
                        >
                          {t.levelCalculator.selectNone}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 @[340px]:grid-cols-2 @[540px]:grid-cols-3 gap-2">
                      {RESOURCE_ORDER.map((key) => {
                        const meta = SYSTEM_RESOURCE_META[key];
                        const count = quickCounts[key];
                        const checked = count > 0;
                        const canDouble = key === "cannon" || key === "missile";

                        return (
                          <div
                            key={key}
                            onClick={() => toggleQuickSystem(key)}
                            role="checkbox"
                            aria-checked={checked}
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === " " || e.key === "Enter") {
                                e.preventDefault();
                                toggleQuickSystem(key);
                              }
                            }}
                            className={cn(
                              "flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-all cursor-pointer select-none",
                              checked
                                ? "bg-black/60 shadow-md"
                                : "bg-black/25 border-white/10 opacity-55 hover:opacity-85 hover:border-white/25"
                            )}
                            style={
                              checked
                                ? {
                                    borderColor: `${meta.color}99`,
                                    boxShadow: `0 0 14px ${meta.color}22`,
                                  }
                                : undefined
                            }
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors"
                                style={
                                  checked
                                    ? {
                                        backgroundColor: meta.color,
                                        borderColor: meta.color,
                                        color: "#0b0f19",
                                      }
                                    : { borderColor: "rgba(255,255,255,0.25)" }
                                }
                              >
                                {checked && <Check className="w-3 h-3 stroke-[3]" />}
                              </span>
                              <img
                                src={resourceIcon(key)}
                                alt={resourceShort(key)}
                                className="w-7 h-7 object-contain shrink-0"
                              />
                              <span className="text-[15px] font-bold text-white truncate">
                                {resourceShort(key)}
                              </span>
                            </div>

                            {checked && canDouble && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  cycleQuickCount(key);
                                }}
                                title={t.levelCalculator.twoWeaponsHint}
                                className={cn(
                                  "px-1.5 py-0.5 rounded text-xs font-black border shrink-0 transition-colors cursor-pointer",
                                  count === 2
                                    ? "bg-white text-black border-white"
                                    : "bg-white/5 text-gray-300 border-white/20 hover:border-white/50"
                                )}
                              >
                                ×{count}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 2: System Level Range + Quick Presets */}
                  <div className="grid grid-cols-2 @[560px]:grid-cols-12 gap-2.5 items-end pt-2 border-t border-white/10">
                    <div className="col-span-2 @[560px]:col-span-4">
                      <label className="block text-[13px] font-bold text-gray-400 uppercase tracking-wider mb-1">
                        {t.levelCalculator.systemLevelRangeLabel}
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { from: 0, to: 4 },
                          { from: 0, to: 8 },
                          { from: 4, to: 8 },
                        ].map((preset) => {
                          const active =
                            quickCurrent === preset.from && quickTarget === preset.to;
                          return (
                            <button
                              key={`${preset.from}-${preset.to}`}
                              type="button"
                              onClick={() => {
                                setQuickCurrent(preset.from);
                                setQuickTarget(preset.to);
                                if (preset.to < 5) setQuickSecLevels([]);
                              }}
                              className={cn(
                                "px-2.5 py-2 rounded-lg text-[13px] font-extrabold border transition-colors cursor-pointer",
                                active
                                  ? "bg-[var(--color-gaming-secondary)]/25 border-[var(--color-gaming-secondary)] text-white"
                                  : "bg-white/5 border-white/10 text-gray-300 hover:text-white"
                              )}
                            >
                              {preset.from} → {preset.to}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="col-span-1 @[560px]:col-span-4">
                      <label className="block text-[13px] font-bold text-gray-400 uppercase tracking-wider mb-1">
                        {t.levelCalculator.currentLevel}
                      </label>
                      <select
                        value={quickCurrent}
                        onChange={(e) => handleQuickCurrentChange(Number(e.target.value))}
                        className="w-full bg-black/60 border border-white/15 rounded-lg px-3 py-2 text-[15px] font-black text-white focus:outline-none focus:border-[var(--color-gaming-secondary)]"
                      >
                        {Array.from({ length: 9 }, (_, i) => i).map((n) => (
                          <option key={n} value={n}>
                            {t.levelCalculator.levelOption} {n}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-span-1 @[560px]:col-span-4">
                      <label className="block text-[13px] font-bold text-gray-400 uppercase tracking-wider mb-1">
                        {t.levelCalculator.targetLevel}
                      </label>
                      <select
                        value={quickTarget}
                        onChange={(e) => handleQuickTargetChange(Number(e.target.value))}
                        className="w-full bg-black/60 border border-[var(--color-gaming-secondary)]/40 rounded-lg px-3 py-2 text-[15px] font-black text-[#ff85a2] focus:outline-none focus:border-[var(--color-gaming-secondary)]"
                      >
                        {Array.from(
                          { length: 9 - quickCurrent },
                          (_, i) => i + quickCurrent
                        ).map((n) => (
                          <option key={n} value={n}>
                            {t.levelCalculator.levelOption} {n}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Step 3: Clear 2nd Option Selector with per-level pills */}
                  <div className="px-3 py-2.5 rounded-xl bg-black/40 border border-white/10 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={quickTarget < 5}
                        onClick={toggleAllQuickSec}
                        className={cn(
                          "flex items-center gap-2.5 text-left",
                          quickTarget < 5 ? "opacity-45 cursor-not-allowed" : "cursor-pointer"
                        )}
                      >
                        <HudCheck
                          checked={
                            quickTarget >= 5 &&
                            SECONDARY_LEVELS.filter((l) => l <= quickTarget).every((l) =>
                              quickSecLevels.includes(l)
                            )
                          }
                          color="secondary"
                        />
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[15px] font-bold text-white">
                              {t.levelCalculator.secondOptionTitle}
                            </span>
                            <div
                              className="relative group"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Info className="w-4 h-4 text-gray-400 cursor-help" />
                              <div className="absolute bottom-full mb-2 left-0 hidden group-hover:block w-64 sm:w-80 max-w-[calc(100vw-3rem)] p-3 bg-[#0b0f19] border border-[var(--color-gaming-secondary)] rounded-lg text-[13px] text-gray-300 z-50 shadow-2xl pointer-events-none">
                                {t.levelCalculator.secondBranchTooltip}
                              </div>
                            </div>
                          </div>
                          <p className="text-xs text-gray-400">
                            {t.levelCalculator.secondOptionHint}
                          </p>
                        </div>
                      </button>

                      {/* Live per-system extra cost badge */}
                      {quickSecCostPerSystem.parts > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold tabular-nums">
                          +{formatNum(quickSecCostPerSystem.parts)} pzs · +
                          {formatNum(quickSecCostPerSystem.silver)} $ {t.levelCalculator.perSystemShort}
                        </span>
                      )}
                    </div>

                    {/* Individual level pills Nv. 5 - Nv. 8 */}
                    <div className="flex flex-wrap items-center gap-1.5 pl-7">
                      {SECONDARY_LEVELS.map((lvl) => {
                        const available = lvl <= quickTarget;
                        const selected = available && quickSecLevels.includes(lvl);
                        const step = systemLevels.find((s) => s.to === lvl);
                        return (
                          <button
                            key={lvl}
                            type="button"
                            disabled={!available}
                            onClick={() => toggleQuickSecLevel(lvl)}
                            title={
                              step
                                ? `Nv. ${lvl}: +${step.secondaryParts} pzs / +${step.secondarySilver} $`
                                : undefined
                            }
                            className={cn(
                              "px-3 py-1 rounded-lg text-xs font-extrabold border transition-all tabular-nums",
                              !available
                                ? "bg-white/[0.02] border-white/5 text-gray-600 cursor-not-allowed"
                                : selected
                                ? "bg-[var(--color-gaming-secondary)]/30 border-[var(--color-gaming-secondary)] text-white cursor-pointer"
                                : "bg-white/5 border-white/15 text-gray-300 hover:border-white/35 cursor-pointer"
                            )}
                          >
                            Nv. {lvl}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Sticky Unified Cost Summary HUD */}
        <aside className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-4 space-y-4 @container">
          <div className="glass-panel rounded-xl p-4 space-y-3 border-[var(--color-gaming-accent)]/25">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
              <h2 className="text-base font-black uppercase tracking-wider text-white">
                {t.levelCalculator.summaryTitle}
              </h2>
              {effectiveMode === "aircraft" && selectedAircraft && (
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-gaming-accent)] truncate">
                  {selectedAircraft.displayName}
                </span>
              )}
            </div>

            {/* Prominent Total Silver */}
            <div className="bg-black/50 border border-white/10 rounded-xl p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 bg-white/5 rounded-lg border border-white/10 shrink-0">
                  <img
                    src="/assets/images/silver.png"
                    alt={t.levelCalculator.totalSilver}
                    className="w-9 h-9 object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-bold uppercase tracking-wider text-gray-400">
                    {t.levelCalculator.totalSilver}
                  </p>
                  <p className="text-3xl font-black text-white leading-tight tabular-nums">
                    {formatNum(totalSilver)}
                  </p>
                  <p className="text-[13px] text-gray-400 tabular-nums">
                    {t.levelCalculator.planeSilverShort}:{" "}
                    <span className="text-gray-200 font-semibold">
                      {formatNum(planeSummary.silver)}
                    </span>{" "}
                    · {t.levelCalculator.systemsSilverShort}:{" "}
                    <span className="text-gray-200 font-semibold">
                      {formatNum(systemsSummary.silver)}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* Compact 2-Column Parts KPI Grid */}
            <div className="grid grid-cols-1 @[290px]:grid-cols-2 gap-2.5">
              <div className="bg-black/40 border border-white/5 rounded-xl p-3 flex items-center gap-2.5">
                <img
                  src="/assets/images/pieces.png"
                  alt={t.levelCalculator.aircraftParts}
                  className="w-8 h-8 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-400 leading-tight">
                    {t.levelCalculator.aircraftParts}
                  </p>
                  <p className="text-xl font-black text-[var(--color-gaming-accent)] tabular-nums leading-tight">
                    {formatNum(planeSummary.parts)}
                  </p>
                </div>
              </div>

              <div className="bg-black/40 border border-white/5 rounded-xl p-3 flex items-center gap-2.5">
                <img
                  src="/assets/images/system-parts.webp"
                  alt={t.levelCalculator.systemPartsTotal}
                  className="w-8 h-8 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-400 leading-tight">
                    {t.levelCalculator.systemPartsTotal}
                  </p>
                  <p className="text-xl font-black text-white tabular-nums leading-tight">
                    {formatNum(systemsSummary.totalParts)}
                  </p>
                </div>
              </div>

              <div className="col-span-1 @[290px]:col-span-2 bg-black/40 border border-white/5 rounded-xl p-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <img
                    src={fusionCoresIcon}
                    alt={t.levelCalculator.advancedParts}
                    className="w-8 h-8 object-contain shrink-0"
                  />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                      {t.levelCalculator.advancedParts}
                    </p>
                    <p className="text-xl font-black text-amber-300 tabular-nums leading-tight">
                      {formatNum(systemsSummary.cores)}
                    </p>
                  </div>
                </div>
                {systemsSummary.cores > 0 && (
                  <span className="text-xs text-gray-400 font-semibold">
                    Nv. 5–8 (1.ª op.)
                  </span>
                )}
              </div>
            </div>

            {/* Breakdown by System Resource Type — unified in BOTH modes */}
            {hasBreakdownEntries && (
              <div className="pt-2 border-t border-white/10 space-y-2">
                <p className="text-[13px] font-bold uppercase tracking-wider text-gray-400">
                  {t.levelCalculator.partsByTypeTitle}
                </p>
                <div className="grid grid-cols-1 @[310px]:grid-cols-2 gap-1.5">
                  {RESOURCE_ORDER.filter((key) => systemsSummary.byResource[key]).map(
                    (key) => {
                      const entry = systemsSummary.byResource[key]!;
                      const iconSrc = resourceIcon(key);
                      return (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-black/40 border border-white/5"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <img
                              src={iconSrc}
                              alt={resourceName(key)}
                              className="w-6 h-6 object-contain shrink-0"
                            />
                            <span className="text-[13px] font-semibold text-gray-200 truncate">
                              {resourceShort(key)}
                              {entry.count > 1 && (
                                <span className="text-gray-400 ml-0.5">
                                  ×{entry.count}
                                </span>
                              )}
                            </span>
                          </div>
                          <span
                            className={cn(
                              "text-[15px] font-black tabular-nums shrink-0",
                              entry.parts > 0 ? "text-white" : "text-gray-600"
                            )}
                          >
                            {formatNum(entry.parts)}
                          </span>
                        </div>
                      );
                    }
                  )}
                </div>
              </div>
            )}

            {/* Collapsible "Lo que ya tengo / Faltante" */}
            <div className="pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowInventory((v) => !v)}
                className="w-full flex items-center justify-between text-[13px] font-bold uppercase tracking-wider text-gray-300 hover:text-[var(--color-gaming-accent)] transition-colors cursor-pointer py-1"
              >
                <span className="flex items-center gap-1.5">
                  <Wallet className="w-4 h-4" />
                  {t.levelCalculator.inventoryToggle}
                </span>
                {showInventory ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              {showInventory && (
                <div className="mt-2 grid grid-cols-1 @[310px]:grid-cols-2 gap-2">
                  {[
                    {
                      label: t.levelCalculator.totalSilver,
                      value: ownedSilver,
                      setter: setOwnedSilver,
                      missing: missingSilver,
                      color: "text-white",
                    },
                    {
                      label: t.levelCalculator.aircraftParts,
                      value: ownedPlaneParts,
                      setter: setOwnedPlaneParts,
                      missing: missingPlaneParts,
                      color: "text-[var(--color-gaming-accent)]",
                    },
                    {
                      label: t.levelCalculator.systemPartsTotal,
                      value: ownedSystemParts,
                      setter: setOwnedSystemParts,
                      missing: missingSystemParts,
                      color: "text-white",
                    },
                    {
                      label: t.levelCalculator.advancedParts,
                      value: ownedAdvParts,
                      setter: setOwnedAdvParts,
                      missing: missingAdvParts,
                      color: "text-amber-300",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="bg-black/40 border border-white/5 rounded-lg p-2.5 space-y-1.5"
                    >
                      <label className="block text-xs font-bold uppercase tracking-wide text-gray-400 truncate">
                        {t.levelCalculator.ownedLabel}: {item.label}
                      </label>
                      <input
                        type="number"
                        min={0}
                        inputMode="numeric"
                        placeholder="0"
                        value={item.value}
                        onChange={(e) => item.setter(e.target.value)}
                        className="w-full bg-black/70 border border-white/10 rounded px-2 py-1 text-sm font-bold text-white focus:outline-none focus:border-[var(--color-gaming-accent)] tabular-nums"
                      />
                      <div className="text-xs font-bold tabular-nums">
                        {item.missing === 0 ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {t.levelCalculator.readyLabel}
                          </span>
                        ) : (
                          <span className="text-amber-300">
                            {t.levelCalculator.missingLabel}:{" "}
                            <span className={item.color}>
                              {formatNum(item.missing)}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Collapsible Level-by-Level Reference Table */}
      <section className="glass-panel rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowReferenceTable((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-extrabold uppercase tracking-wider text-gray-200 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Table2 className="w-4 h-4 text-[var(--color-gaming-accent)]" />
            {t.levelCalculator.breakdownToggle}
          </span>
          {showReferenceTable ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>

        {showReferenceTable && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 p-4 pt-2 border-t border-white/10">
            {/* Aircraft 1->20 table */}
            <div className="space-y-2">
              <h3 className="text-sm font-black uppercase tracking-wider text-[var(--color-gaming-accent)]">
                {t.levelCalculator.planeSectionTitle} (1 → 20)
              </h3>
              <div className="overflow-x-auto rounded-lg border border-white/10 bg-black/40">
                <table className="w-full text-[13px] tabular-nums">
                  <thead className="bg-white/5 text-gray-300 uppercase text-xs">
                    <tr>
                      <th className="py-2 px-2.5 text-left">{t.levelCalculator.levelCol}</th>
                      <th className="py-2 px-2.5 text-right">{t.levelCalculator.pieces}</th>
                      <th className="py-2 px-2.5 text-right">{t.levelCalculator.silver}</th>
                      <th className="py-2 px-2.5 text-right">+{t.levelCalculator.hpGain}</th>
                      <th className="py-2 px-2.5 text-right">+{t.levelCalculator.damageGain}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {aircraftLevels.map((step) => {
                      const inRange =
                        includePlane && step.from >= currentLevel && step.to <= targetLevel;
                      return (
                        <tr
                          key={step.to}
                          className={cn(
                            inRange
                              ? "bg-[var(--color-gaming-accent)]/10 text-white font-semibold"
                              : "text-gray-400"
                          )}
                        >
                          <td className="py-1.5 px-2.5">
                            {step.from} → {step.to}
                          </td>
                          <td className="py-1.5 px-2.5 text-right">{formatNum(step.parts)}</td>
                          <td className="py-1.5 px-2.5 text-right">{formatNum(step.silver)}</td>
                          <td className="py-1.5 px-2.5 text-right text-emerald-300">
                            {step.hpPct > 0 ? `+${step.hpPct}%` : "—"}
                          </td>
                          <td className="py-1.5 px-2.5 text-right text-rose-300">
                            {step.damagePct > 0 ? `+${step.damagePct}%` : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Systems 0->8 table */}
            <div className="space-y-2">
              <h3 className="text-sm font-black uppercase tracking-wider text-[var(--color-gaming-secondary)]">
                {t.levelCalculator.systemsSectionTitle} (0 → 8)
              </h3>
              <div className="overflow-x-auto rounded-lg border border-white/10 bg-black/40">
                <table className="w-full text-[13px] tabular-nums">
                  <thead className="bg-white/5 text-gray-300 uppercase text-xs">
                    <tr>
                      <th className="py-2 px-2.5 text-left">{t.levelCalculator.levelCol}</th>
                      <th className="py-2 px-2.5 text-right" colSpan={3}>
                        {t.levelCalculator.branch1Col} (P / $ / Adv)
                      </th>
                      <th className="py-2 px-2.5 text-right" colSpan={2}>
                        {t.levelCalculator.branch2Col} (P / $)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {systemLevels.map((step) => (
                      <tr key={step.to} className="text-gray-200">
                        <td className="py-1.5 px-2.5 font-bold text-white">
                          {step.from} → {step.to}
                        </td>
                        <td className="py-1.5 px-2.5 text-right">{formatNum(step.parts)}</td>
                        <td className="py-1.5 px-2.5 text-right">{formatNum(step.silver)}</td>
                        <td className="py-1.5 px-2.5 text-right text-amber-300 font-bold">
                          {step.cores > 0 ? step.cores : "—"}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-amber-200">
                          {step.hasSecondaryBranch ? formatNum(step.secondaryParts) : "—"}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-amber-200">
                          {step.hasSecondaryBranch ? formatNum(step.secondarySilver) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-gray-400">
                {t.levelCalculator.secondBranchTooltip}
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
