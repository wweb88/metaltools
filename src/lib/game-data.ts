export type LocalizedText = {
  es: string;
  en: string;
};

export type AircraftRoleCode = "LGT" | "MED" | "HVY" | "INT" | "ATK";

export type SystemResourceKey =
  | "airframe"
  | "engine"
  | "avionics"
  | "cannon"
  | "missile"
  | "rocket";

export type ResourceKey = SystemResourceKey | "fusionCores" | "silver";

export interface GameResource {
  configId: string;
  name: LocalizedText;
  icon?: string | null;
}

export interface HangarLevelEntry {
  level: number;
  incrementalCost: number;
  cumulativeCost: number;
  planesRequired: number;
}

export interface AircraftLevelStep {
  from: number;
  to: number;
  parts: number;
  silver: number;
  hpPct: number;
  damagePct: number;
}

export interface SystemLevelStep {
  from: number;
  to: number;
  parts: number;
  silver: number;
  cores: number;
  secondaryParts: number;
  secondarySilver: number;
  secondaryCores: number;
  hasSecondaryBranch: boolean;
}

export interface GameUpgradeNodeStat {
  label: LocalizedText;
  pct: number;
  beneficial: boolean;
}

export interface GameUpgradeNode {
  level: number;
  option: number;
  name: LocalizedText;
  icon?: string | null;
  stats: GameUpgradeNodeStat[];
}

export interface GameRecommendedMod {
  id: string;
  legacyId: number;
  name: LocalizedText;
  icon?: string | null;
}

export interface GameRecommendedBuild {
  modes: number[]; // 1 = Air Superiority, 2 = Team Deathmatch, 3 = Priority Target
  tacticalImage?: string | null;
  mods: GameRecommendedMod[];
  trackChoices: Record<string, number[]>; // system.id -> [nv5, nv6, nv7, nv8] (0=top, 1=bottom)
}

export interface SystemTrackTypeMeta {
  resourceKey: SystemResourceKey;
  label: LocalizedText;
  requiredAircraftLevels: number[];
  branchNames?: [LocalizedText, LocalizedText];
}

export interface GameMod {
  id: string;
  category: string;
  maxLevel: number;
  name: LocalizedText;
  description: LocalizedText;
}

export interface GameTrait {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  icon?: string | null;
}

export interface GameAbilityLevelBonus {
  label: LocalizedText;
  values: {
    es: string[];
    en: string[];
  };
}

export interface GameAbility {
  id: string;
  maxLevel: number;
  name: LocalizedText;
  description: LocalizedText;
  descriptionsByLevel?: {
    es: string[];
    en: string[];
  };
  levelBonuses?: GameAbilityLevelBonus[];
  icon?: string | null;
}

export interface GameAircraftSystem {
  id: string;
  type: string;
  resourceKey: SystemResourceKey;
  subName: LocalizedText;
  requiredAircraftLevels: number[];
  branchNames?: [LocalizedText, LocalizedText];
  nodes?: GameUpgradeNode[];
}

export interface GameAircraftWeapon {
  id: string;
  type: string;
  range: string;
  count: number;
  ammo?: number;
  infiniteAmmo?: boolean;
  name: LocalizedText;
  icon?: string | null;
  guidanceIcon?: string | null;
}

export interface GameAircraftBaseStats {
  hp: number;
  abSpeedKmh: number;
  cruiseSpeedKmh: number;
  abAccel: number;
  turnRate: number;
  fuelSec: number;
  fuelRegenSec: number;
  radarRangeM: number;
  durabilityRating: number;
  speedRating: number;
  maneuverabilityRating: number;
  difficulty: number;
}

export interface GameAircraft {
  id: string;
  slug: string;
  familyId: string;
  designation: string;
  name: string;
  displayName: string;
  description: LocalizedText;
  role: AircraftRoleCode;
  roleFull: string;
  hangarLevel: number;
  sortOrder: number;
  modSlotUnlockLevels: number[];
  icon: string | null;
  cardImage: string | null;
  imageBig: string | null;
  baseStats: GameAircraftBaseStats;
  traits: string[];
  activeAbility: GameAbility | null;
  passiveAbility: GameAbility | null;
  systems: GameAircraftSystem[];
  weapons: GameAircraftWeapon[];
  recommendedBuilds?: GameRecommendedBuild[];
}

export interface GameData {
  meta: {
    bundleVersion: string;
    clientBuildId: string;
    clientPlatformVersion: number;
    contentManifestHash?: string;
    extractedAtUtc: string;
    aircraftCount: number;
  };
  resources: Record<ResourceKey, GameResource>;
  hangarLevels: HangarLevelEntry[];
  upgradeCosts: {
    aircraftLevels: AircraftLevelStep[];
    systemLevels: SystemLevelStep[];
    systemTrackTypes: Record<string, SystemTrackTypeMeta>;
  };
  mods: GameMod[];
  traits: GameTrait[];
  aircraft: GameAircraft[];
}

/**
 * Verified fallback upgrade tables matching the live upgrade_v2 client data
 * so the calculator renders instantaneously before /assets/files/game-data.json finishes loading.
 */
export const FALLBACK_AIRCRAFT_LEVELS: AircraftLevelStep[] = [
  { from: 1, to: 2, parts: 25, silver: 75, hpPct: 8, damagePct: 8 },
  { from: 2, to: 3, parts: 50, silver: 150, hpPct: 6, damagePct: 6 },
  { from: 3, to: 4, parts: 75, silver: 300, hpPct: 6, damagePct: 6 },
  { from: 4, to: 5, parts: 150, silver: 600, hpPct: 4, damagePct: 4 },
  { from: 5, to: 6, parts: 225, silver: 1000, hpPct: 0, damagePct: 1 },
  { from: 6, to: 7, parts: 300, silver: 1300, hpPct: 2, damagePct: 0 },
  { from: 7, to: 8, parts: 375, silver: 1625, hpPct: 2, damagePct: 0 },
  { from: 8, to: 9, parts: 450, silver: 2000, hpPct: 2, damagePct: 2 },
  { from: 9, to: 10, parts: 525, silver: 2250, hpPct: 3, damagePct: 0 },
  { from: 10, to: 11, parts: 600, silver: 2600, hpPct: 1, damagePct: 2 },
  { from: 11, to: 12, parts: 650, silver: 2950, hpPct: 2, damagePct: 1 },
  { from: 12, to: 13, parts: 725, silver: 3250, hpPct: 2, damagePct: 0 },
  { from: 13, to: 14, parts: 800, silver: 3600, hpPct: 1, damagePct: 0 },
  { from: 14, to: 15, parts: 875, silver: 3900, hpPct: 1, damagePct: 0 },
  { from: 15, to: 16, parts: 925, silver: 4250, hpPct: 1, damagePct: 0 },
  { from: 16, to: 17, parts: 1000, silver: 4550, hpPct: 1, damagePct: 0 },
  { from: 17, to: 18, parts: 1075, silver: 4900, hpPct: 1, damagePct: 0 },
  { from: 18, to: 19, parts: 1150, silver: 5200, hpPct: 1, damagePct: 0 },
  { from: 19, to: 20, parts: 1225, silver: 5500, hpPct: 1, damagePct: 0 },
];

export const FALLBACK_SYSTEM_LEVELS: SystemLevelStep[] = [
  { from: 0, to: 1, parts: 200, silver: 400, cores: 0, secondaryParts: 0, secondarySilver: 0, secondaryCores: 0, hasSecondaryBranch: false },
  { from: 1, to: 2, parts: 275, silver: 600, cores: 0, secondaryParts: 0, secondarySilver: 0, secondaryCores: 0, hasSecondaryBranch: false },
  { from: 2, to: 3, parts: 350, silver: 800, cores: 0, secondaryParts: 0, secondarySilver: 0, secondaryCores: 0, hasSecondaryBranch: false },
  { from: 3, to: 4, parts: 500, silver: 1100, cores: 0, secondaryParts: 0, secondarySilver: 0, secondaryCores: 0, hasSecondaryBranch: false },
  { from: 4, to: 5, parts: 675, silver: 1500, cores: 1, secondaryParts: 170, secondarySilver: 400, secondaryCores: 0, hasSecondaryBranch: true },
  { from: 5, to: 6, parts: 900, silver: 2000, cores: 1, secondaryParts: 220, secondarySilver: 525, secondaryCores: 0, hasSecondaryBranch: true },
  { from: 6, to: 7, parts: 1100, silver: 2600, cores: 1, secondaryParts: 260, secondarySilver: 675, secondaryCores: 0, hasSecondaryBranch: true },
  { from: 7, to: 8, parts: 1500, silver: 3500, cores: 1, secondaryParts: 350, secondarySilver: 900, secondaryCores: 0, hasSecondaryBranch: true },
];

export const SYSTEM_RESOURCE_META: Record<
  SystemResourceKey,
  { color: string; short: LocalizedText; icon: string }
> = {
  airframe: {
    color: "#38bdf8",
    short: { es: "Fuselaje", en: "Fuselage" },
    icon: "/assets/images/parts/airframe.png",
  },
  engine: {
    color: "#a78bfa",
    short: { es: "Motor", en: "Engine" },
    icon: "/assets/images/parts/engine.png",
  },
  avionics: {
    color: "#4ade80",
    short: { es: "Aviónica", en: "Avionics" },
    icon: "/assets/images/parts/avionics.png",
  },
  cannon: {
    color: "#facc15",
    short: { es: "Cañón", en: "Cannon" },
    icon: "/assets/images/parts/cannon.png",
  },
  missile: {
    color: "#fb923c",
    short: { es: "Misil", en: "Missile" },
    icon: "/assets/images/parts/missile.png",
  },
  rocket: {
    color: "#f87171",
    short: { es: "Cohete", en: "Rocket" },
    icon: "/assets/images/parts/rocket.png",
  },
};

export const ROLE_COLORS: Record<AircraftRoleCode, string> = {
  LGT: "#9252E1",
  MED: "#CC7A31",
  HVY: "#C24740",
  INT: "#2A8FCD",
  ATK: "#29A292",
};

let cachedGameData: GameData | null = null;
let pendingPromise: Promise<GameData | null> | null = null;

export async function fetchGameData(): Promise<GameData | null> {
  if (cachedGameData) return cachedGameData;
  if (pendingPromise) return pendingPromise;

  pendingPromise = fetch("/assets/files/game-data.json")
    .then(async (res) => {
      if (!res.ok) throw new Error(`Failed to fetch game-data.json (${res.status})`);
      const data = (await res.json()) as GameData;
      cachedGameData = data;
      return data;
    })
    .catch((err) => {
      console.error("Error loading game-data.json:", err);
      return null;
    })
    .finally(() => {
      pendingPromise = null;
    });

  return pendingPromise;
}

/** Max subsystem level (0..8) unlocked by a given aircraft base level (1..20). */
export function getMaxUnlockedSystemLevel(
  requiredAircraftLevels: number[],
  aircraftLevel: number
): number {
  let maxLvl = 0;
  for (let i = 0; i < requiredAircraftLevels.length; i++) {
    if (requiredAircraftLevels[i] <= aircraftLevel) {
      maxLvl = i + 1;
    }
  }
  return maxLvl;
}
