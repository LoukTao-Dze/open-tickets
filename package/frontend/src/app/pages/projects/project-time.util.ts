const MINUTE_IN_MS = 60_000;
const DAY_IN_MS = 24 * 60 * MINUTE_IN_MS;
const RELATIVE_TIME_UNITS = [
  { unit: 'year', milliseconds: 365.25 * DAY_IN_MS },
  { unit: 'month', milliseconds: (365.25 / 12) * DAY_IN_MS },
  { unit: 'day', milliseconds: DAY_IN_MS },
  { unit: 'hour', milliseconds: 60 * MINUTE_IN_MS },
  { unit: 'minute', milliseconds: MINUTE_IN_MS },
] as const;
const RELATIVE_TIME_FORMAT = new Intl.RelativeTimeFormat('en', { numeric: 'always' });

export function formatUpdatedAt(updatedAt: string | undefined): string {
  const timestamp = updatedAt ? Date.parse(updatedAt) : NaN;
  if (!Number.isFinite(timestamp)) {
    return 'Update time unavailable';
  }

  const difference = timestamp - Date.now();
  if (Math.abs(difference) < MINUTE_IN_MS) {
    return 'few minute';
  }
  const unit =
    RELATIVE_TIME_UNITS.find((entry) => Math.abs(difference) >= entry.milliseconds) ??
    RELATIVE_TIME_UNITS[RELATIVE_TIME_UNITS.length - 1];
  return RELATIVE_TIME_FORMAT.format(Math.trunc(difference / unit.milliseconds), unit.unit);
}

export function sortByLatestUpdate<T extends { updatedAt?: string }>(items: readonly T[]): T[] {
  const updatedTime = (item: T) => Date.parse(item.updatedAt ?? '') || 0;
  return [...items].sort((first, second) => updatedTime(second) - updatedTime(first));
}
