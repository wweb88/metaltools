import type {
  EventOverride,
  GameModeId,
  MapId,
  RotationScheduleData,
  RotationSlotEvent,
} from "./rotation-catalog";

export const REFERENCE_UNIX = 1483315200; // 2017-01-02T00:00:00Z (Monday)
export const CYCLE_SECONDS = 604800; // 7 days
export const SLOT_DURATION = 1800; // 30 minutes
export const TOTAL_SLOTS = 336; // 604800 / 1800

export interface RotationTiming {
  nowSec: number;
  elapsed: number;
  slotIndex: number;
  secondsIntoSlot: number;
  secondsRemaining: number;
  slotStartUnix: number;
  slotEndUnix: number;
  progressPercent: number;
}

export interface ResolvedSlot {
  slotIndex: number;
  offset: number;
  isCurrent: boolean;
  startUnix: number;
  endUnix: number;
  event: RotationSlotEvent;
}

export interface FoundOccurrence {
  slot: ResolvedSlot;
  isCurrent: boolean;
  secondsUntilStart: number;
}

const CADENCE_MODES: readonly GameModeId[] = [
  "deathmatch",
  "control",
  "deathmatch",
  "prioritytarget",
];

/**
 * Deterministic 2-hour cadence:
 * :00 even UTC -> deathmatch, :30 even UTC -> control,
 * :00 odd UTC  -> deathmatch, :30 odd UTC  -> prioritytarget.
 */
export function getExpectedModeForSlot(slotIndex: number): GameModeId {
  const normalized = ((slotIndex % 4) + 4) % 4;
  return CADENCE_MODES[normalized];
}

export function computeRotationTiming(
  nowMs: number,
  schedule?: Pick<
    RotationScheduleData,
    "referenceUnixSeconds" | "repeatAfterSeconds" | "slotDurationSeconds"
  >
): RotationTiming {
  const refUnix = schedule?.referenceUnixSeconds ?? REFERENCE_UNIX;
  const cycleSec = schedule?.repeatAfterSeconds ?? CYCLE_SECONDS;
  const slotDur = schedule?.slotDurationSeconds ?? SLOT_DURATION;

  const nowSec = Math.floor(nowMs / 1000);
  const elapsed = (((nowSec - refUnix) % cycleSec) + cycleSec) % cycleSec;
  const slotIndex = Math.floor(elapsed / slotDur);
  const secondsIntoSlot = elapsed % slotDur;
  const secondsRemaining = slotDur - secondsIntoSlot;
  const slotStartUnix = nowSec - secondsIntoSlot;
  const slotEndUnix = slotStartUnix + slotDur;
  const progressPercent = (secondsIntoSlot / slotDur) * 100;

  return {
    nowSec,
    elapsed,
    slotIndex,
    secondsIntoSlot,
    secondsRemaining,
    slotStartUnix,
    slotEndUnix,
    progressPercent,
  };
}

export function resolveSlotEvent(
  schedule: RotationScheduleData,
  slotIndex: number
): RotationSlotEvent {
  const total = schedule.events.length;
  if (total === 0) {
    return {
      startTimeUnixSeconds: 0,
      map: "Canyon",
      variant: "day",
      mode: getExpectedModeForSlot(slotIndex),
    };
  }
  const wrapped = ((slotIndex % total) + total) % total;
  return schedule.events[wrapped];
}

export function getUpcomingSlots(
  schedule: RotationScheduleData,
  nowMs: number,
  count = 8
): ResolvedSlot[] {
  const slotDur = schedule.slotDurationSeconds || SLOT_DURATION;
  const timing = computeRotationTiming(nowMs, schedule);
  const totalSlots = schedule.events.length || TOTAL_SLOTS;

  const result: ResolvedSlot[] = [];
  for (let offset = 0; offset < count; offset++) {
    const slotIndex = (timing.slotIndex + offset) % totalSlots;
    const startUnix = timing.slotStartUnix + offset * slotDur;
    const endUnix = startUnix + slotDur;
    result.push({
      slotIndex,
      offset,
      isCurrent: offset === 0,
      startUnix,
      endUnix,
      event: resolveSlotEvent(schedule, slotIndex),
    });
  }
  return result;
}

export function getActiveOverride(
  overrides: EventOverride[],
  nowMs: number
): EventOverride | null {
  const nowSec = Math.floor(nowMs / 1000);
  for (const item of overrides) {
    if (
      typeof item.startTimeUnixSeconds === "number" &&
      typeof item.endTimeUnixSeconds === "number" &&
      nowSec >= item.startTimeUnixSeconds &&
      nowSec < item.endTimeUnixSeconds
    ) {
      return item;
    }
  }
  return null;
}

export function findNextOccurrences(
  schedule: RotationScheduleData,
  nowMs: number,
  filters: { map?: MapId | "ALL"; mode?: GameModeId | "ALL" },
  limit = 4
): FoundOccurrence[] {
  const slotDur = schedule.slotDurationSeconds || SLOT_DURATION;
  const timing = computeRotationTiming(nowMs, schedule);
  const totalSlots = schedule.events.length || TOTAL_SLOTS;
  const matches: FoundOccurrence[] = [];

  for (let offset = 0; offset < totalSlots; offset++) {
    const slotIndex = (timing.slotIndex + offset) % totalSlots;
    const event = resolveSlotEvent(schedule, slotIndex);

    const mapMatch = !filters.map || filters.map === "ALL" || event.map === filters.map;
    const modeMatch = !filters.mode || filters.mode === "ALL" || event.mode === filters.mode;
    if (!mapMatch || !modeMatch) continue;

    const startUnix = timing.slotStartUnix + offset * slotDur;
    const endUnix = startUnix + slotDur;
    const isCurrent = offset === 0;
    const secondsUntilStart = isCurrent ? 0 : Math.max(0, startUnix - timing.nowSec);

    matches.push({
      slot: {
        slotIndex,
        offset,
        isCurrent,
        startUnix,
        endUnix,
        event,
      },
      isCurrent,
      secondsUntilStart,
    });

    if (matches.length >= limit) break;
  }

  return matches;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, "0");
}

export function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${pad2(mins)}:${pad2(secs)}`;
}

export function formatLongCountdown(seconds: number, lang: "es" | "en"): string {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${mins}m`;
  }
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m ${pad2(secs)}s`;
  }
  return lang === "es" ? `${secs}s` : `${secs}s`;
}

export function formatUtcClock(date: Date): string {
  return `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}`;
}

export function formatLocalClock(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

export function formatLocalTimeShort(unixSec: number): string {
  const date = new Date(unixSec * 1000);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function formatUtcTimeShort(unixSec: number): string {
  const date = new Date(unixSec * 1000);
  return `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
}

export function formatLocalDayAndTime(
  unixSec: number,
  lang: "es" | "en",
  nowMs: number
): string {
  const target = new Date(unixSec * 1000);
  const now = new Date(nowMs);

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  const dayDiff = Math.round((startOfTarget - startOfToday) / 86400000);

  const timeStr = formatLocalTimeShort(unixSec);
  if (dayDiff === 0) {
    return `${lang === "es" ? "Hoy" : "Today"} ${timeStr}`;
  }
  if (dayDiff === 1) {
    return `${lang === "es" ? "Mañana" : "Tomorrow"} ${timeStr}`;
  }

  const weekday = target.toLocaleDateString(lang === "es" ? "es-ES" : "en-US", {
    weekday: "short",
  });
  const capWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1).replace(/\.$/, "");
  return `${capWeekday} ${timeStr}`;
}
