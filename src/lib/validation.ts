export const MAX_RECORDS = 10000;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
export function isFiniteRange(
  value: unknown,
  min = 0,
  max = 1e12
): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  );
}
export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return (
    Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
  );
}
export function isTimestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 40 &&
    /^\d{4}-\d{2}-\d{2}T/.test(value) &&
    isCalendarDate(value.slice(0, 10)) &&
    Number.isFinite(Date.parse(value))
  );
}
export function uniqueIds(items: { id: string | number }[]) {
  return (
    items.every(
      (item) =>
        !!item && (typeof item.id === 'string' || typeof item.id === 'number')
    ) && new Set(items.map((item) => String(item.id))).size === items.length
  );
}
export function boundedText(value: unknown, max = 300): value is string {
  return typeof value === 'string' && value.length <= max;
}
