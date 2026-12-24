export function formatUtcTimestamp(iso: string | null | undefined, locale: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(locale)
}

export function formatPercent(numerator: number, denominator: number): string {
  if (denominator <= 0) return '0.0%'
  return `${((numerator * 100) / denominator).toFixed(1)}%`
}

export function formatShortDate(isoDate: string): string {
  return isoDate.length >= 10 ? isoDate.slice(5, 10) : isoDate
}
