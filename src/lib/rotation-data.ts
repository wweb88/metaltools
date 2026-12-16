import type {
  EventOverride,
  GameModeId,
  MapId,
  RankedMapPools,
  RotationScheduleData,
} from "./rotation-catalog";

interface RawRankedPoolEntry {
  mode: GameModeId;
  maps: MapId[];
}

interface RawRankedMapPools {
  pools?: RawRankedPoolEntry[];
}

interface RawEventsOverride {
  overrides?: EventOverride[];
}

async function fetchJsonClean<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }
  const text = await response.text();
  const cleanText = text.replace(/^\uFEFF/, "");
  return JSON.parse(cleanText) as T;
}

export async function fetchRotationSchedule(): Promise<RotationScheduleData> {
  return fetchJsonClean<RotationScheduleData>(
    "/assets/files/rotation/rotation-schedule.json"
  );
}

export async function fetchRankedMapPools(): Promise<RankedMapPools> {
  const raw = await fetchJsonClean<RankedMapPools | RawRankedMapPools>(
    "/assets/files/rotation/ranked-map-pools.json"
  );

  if (
    raw &&
    typeof raw === "object" &&
    "pools" in raw &&
    Array.isArray(raw.pools)
  ) {
    return raw.pools.reduce<RankedMapPools>(
      (acc, pool) => {
        if (pool?.mode && Array.isArray(pool.maps)) {
          acc[pool.mode] = pool.maps;
        }
        return acc;
      },
      { deathmatch: [], control: [], prioritytarget: [] }
    );
  }

  return raw as RankedMapPools;
}

export async function fetchEventsOverride(): Promise<EventOverride[]> {
  try {
    const data = await fetchJsonClean<EventOverride[] | RawEventsOverride>(
      "/assets/files/rotation/events-override.json"
    );
    if (Array.isArray(data)) {
      return data;
    }
    if (
      data &&
      typeof data === "object" &&
      Array.isArray((data as RawEventsOverride).overrides)
    ) {
      return (data as RawEventsOverride).overrides ?? [];
    }
    return [];
  } catch (error) {
    console.warn("Unable to load events-override.json, defaulting to empty.", error);
    return [];
  }
}
