export type GameModeId = "control" | "deathmatch" | "prioritytarget";

export type MapId =
  | "Canyon"
  | "Colossus"
  | "Seastacks"
  | "Arctic"
  | "Volcano"
  | "Stoneforest"
  | "Countdown";

export type MapVariant = "day" | "sunrise" | "snow";

export interface RotationSlotEvent {
  index?: number;
  startTimeUnixSeconds: number;
  map: MapId;
  variant: MapVariant;
  mode: GameModeId;
  eventId?: string;
}

export interface RotationScheduleData {
  bundleVersion?: string;
  clientBuildId?: string;
  source?: string;
  identifier?: string;
  referenceUnixSeconds: number;
  repeatAfterSeconds: number;
  slotDurationSeconds: number;
  isMockData?: boolean;
  events: RotationSlotEvent[];
}

export type RankedMapPools = Record<GameModeId, MapId[]>;

export interface EventOverride {
  id?: string;
  titleEs: string;
  titleEn?: string;
  descriptionEs?: string;
  descriptionEn?: string;
  startTimeUnixSeconds: number;
  endTimeUnixSeconds: number;
  mode?: GameModeId;
  map?: MapId;
  variant?: MapVariant;
  badgeEs?: string;
  badgeEn?: string;
}

export interface ModeMeta {
  id: GameModeId;
  badgeEs: string;
  badgeEn: string;
  nameEs: string;
  nameEn: string;
  accent: string;
  icon: string;
  rulesEs: string;
  rulesEn: string;
}

export interface MapMeta {
  id: MapId;
  nameEs: string;
  nameEn: string;
  variants: MapVariant[];
  fallbackGradient: string;
}

export interface VariantMeta {
  id: MapVariant;
  labelEs: string;
  labelEn: string;
  showBadge: boolean;
}

export const MODE_ORDER: GameModeId[] = [
  "control",
  "deathmatch",
  "prioritytarget",
];

export const MAP_ORDER: MapId[] = [
  "Canyon",
  "Colossus",
  "Seastacks",
  "Arctic",
  "Volcano",
  "Stoneforest",
  "Countdown",
];

export const MODE_CATALOG: Record<GameModeId, ModeMeta> = {
  control: {
    id: "control",
    badgeEs: "SA",
    badgeEn: "AS",
    nameEs: "Superioridad aérea",
    nameEn: "Air Superiority",
    accent: "#2fbcd6",
    icon: "/assets/images/modsGames/Gamemode-icons-control-points.webp",
    rulesEs:
      "Captura los puntos de control para ganar puntuación con el tiempo. El primer equipo en llegar a 200 gana.",
    rulesEn:
      "Capture control points to score over time. The first team to reach 200 wins.",
  },
  deathmatch: {
    id: "deathmatch",
    badgeEs: "TDM",
    badgeEn: "TDM",
    nameEs: "Combate a muerte por equipos",
    nameEn: "Team Deathmatch",
    accent: "#4a9be0",
    icon: "/assets/images/modsGames/Gamemode-icons-death-match.webp",
    rulesEs:
      "El primer equipo que logre 20 bajas gana. Si se acaba el tiempo, gana quien tenga más bajas.",
    rulesEn:
      "The first team to get 20 kills wins. If time runs out, the team with the most kills wins.",
  },
  prioritytarget: {
    id: "prioritytarget",
    badgeEs: "PT",
    badgeEn: "PT",
    nameEs: "Objetivo prioritario",
    nameEn: "Priority Target",
    accent: "#a06ad9",
    icon: "/assets/images/modsGames/PriorityTarget.webp",
    rulesEs:
      "Captura el objetivo para convertirte en objetivo prioritario y mantente con vida para sumar puntos.",
    rulesEn:
      "Capture the objective to become the Priority Target and stay alive to earn points.",
  },
};

export const MAP_CATALOG: Record<MapId, MapMeta> = {
  Canyon: {
    id: "Canyon",
    nameEs: "Cañón carmesí",
    nameEn: "Crimson Canyon",
    variants: ["day", "sunrise"],
    fallbackGradient:
      "linear-gradient(135deg, #1b0e0d 0%, #592217 55%, #8c4223 100%)",
  },
  Colossus: {
    id: "Colossus",
    nameEs: "Coloso",
    nameEn: "Colossus",
    variants: ["day"],
    fallbackGradient:
      "linear-gradient(135deg, #0b1523 0%, #19334d 55%, #2b5170 100%)",
  },
  Seastacks: {
    id: "Seastacks",
    nameEs: "Tormenta desatada",
    nameEn: "Stormbreak",
    variants: ["day"],
    fallbackGradient:
      "linear-gradient(135deg, #0b131d 0%, #1b2b3a 55%, #354f63 100%)",
  },
  Arctic: {
    id: "Arctic",
    nameEs: "Rumbo al hielo",
    nameEn: "Icebound",
    variants: ["day", "snow"],
    fallbackGradient:
      "linear-gradient(135deg, #0b1a2a 0%, #1d4466 55%, #538fb8 100%)",
  },
  Volcano: {
    id: "Volcano",
    nameEs: "Crisol",
    nameEn: "Crucible",
    variants: ["day"],
    fallbackGradient:
      "linear-gradient(135deg, #120c11 0%, #331515 55%, #702418 100%)",
  },
  Stoneforest: {
    id: "Stoneforest",
    nameEs: "Bosque de Piedra",
    nameEn: "Stone Forest",
    variants: ["day"],
    fallbackGradient:
      "linear-gradient(135deg, #0d181e 0%, #1c3b3d 55%, #3c6b66 100%)",
  },
  Countdown: {
    id: "Countdown",
    nameEs: "Cuenta atrás",
    nameEn: "Countdown",
    variants: ["day"],
    fallbackGradient:
      "linear-gradient(135deg, #0b101b 0%, #17263f 55%, #2c4466 100%)",
  },
};

export const VARIANT_META: Record<MapVariant, VariantMeta> = {
  day: {
    id: "day",
    labelEs: "Día",
    labelEn: "Day",
    showBadge: false,
  },
  sunrise: {
    id: "sunrise",
    labelEs: "Amanecer",
    labelEn: "Sunrise",
    showBadge: true,
  },
  snow: {
    id: "snow",
    labelEs: "Nieve",
    labelEn: "Snow",
    showBadge: true,
  },
};

/**
 * Centralized map asset dictionary.
 * Drop real `.jpg` / `.webp` renders here and update the path to swap placeholders.
 */
export const MAP_ASSETS: Record<MapId, Partial<Record<MapVariant, string>> & { day: string }> = {
  Canyon: {
    day: "/assets/images/maps/wall-canyon.jpg",
  },
  Colossus: {
    day: "/assets/images/maps/wall-colossus.jpg",
  },
  Seastacks: {
    day: "/assets/images/maps/wall-seastacks.jpg",
  },
  Arctic: {
    day: "/assets/images/maps/wall-arctic.jpg",
  },
  Volcano: {
    day: "/assets/images/maps/wall-volcano.jpg",
  },
  Stoneforest: {
    day: "/assets/images/maps/wall-stoneforest.jpg",
  },
  Countdown: {
    day: "/assets/images/maps/wall-countdown.jpg",
  },
};

export function getMapImagePath(map: MapId, variant: MapVariant): string {
  const assets = MAP_ASSETS[map];
  return assets[variant] ?? assets.day;
}
