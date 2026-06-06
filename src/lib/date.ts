export function todayKey(date = new Date()) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 10);
}

export function dateKeyFromMs(ms?: number) {
  if (!ms) {
    return todayKey();
  }

  return todayKey(new Date(ms));
}

export function addDaysKey(days: number, date = new Date()) {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + days);
  return todayKey(nextDate);
}

export function daysUntil(dateKey?: string) {
  if (!dateKey) {
    return null;
  }

  const today = new Date(`${todayKey()}T00:00:00`);
  const target = new Date(`${dateKey}T00:00:00`);
  const dayMs = 24 * 60 * 60 * 1000;

  return Math.ceil((target.getTime() - today.getTime()) / dayMs);
}

export function isPastDateKey(dateKey?: string) {
  const remainingDays = daysUntil(dateKey);
  return remainingDays !== null && remainingDays < 0;
}

export function formatTime(ms?: number) {
  if (!ms) {
    return "Just now";
  }

  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(ms));
}

export function timestampToMillis(value: unknown): number | undefined {
  if (!value) {
    return undefined;
  }

  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "object" && value !== null) {
    const possibleTimestamp = value as { toMillis?: () => number; seconds?: number };

    if (typeof possibleTimestamp.toMillis === "function") {
      return possibleTimestamp.toMillis();
    }

    if (typeof possibleTimestamp.seconds === "number") {
      return possibleTimestamp.seconds * 1000;
    }
  }

  return undefined;
}
