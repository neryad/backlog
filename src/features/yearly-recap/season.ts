/**
 * Shows the current year as a live preview from Dec 27, then the finished
 * previous year from Jan 1 through Feb 5, using the device's local time.
 */
export function getActiveYearlyRecapYear(now = new Date()): number | null {
  const currentYear = now.getFullYear();
  const previewStart = new Date(currentYear, 11, 27, 0, 0, 0, 0);
  const nextYearStart = new Date(currentYear + 1, 0, 1, 0, 0, 0, 0);
  const seasonStart = new Date(currentYear, 0, 1, 0, 0, 0, 0);
  const seasonEnd = new Date(currentYear, 1, 6, 0, 0, 0, 0);

  if (now >= previewStart && now < nextYearStart) return currentYear;
  if (now >= seasonStart && now < seasonEnd) return currentYear - 1;
  return null;
}

export function isYearlyRecapPreview(year: number, now = new Date()): boolean {
  return year === now.getFullYear() && now.getMonth() === 11 && now.getDate() >= 27;
}
