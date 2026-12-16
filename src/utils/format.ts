export function formatBytes(bytes: number): string {
  if (!bytes) return '0 Б'
  const units = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ']
  let i = 0
  let val = bytes
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024
    i++
  }
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

export function formatDuration(seconds: number): string {
  if (!isFinite(seconds) || seconds <= 0) return 'расчёт...'
  const s = Math.round(seconds)
  if (s < 60) return `осталось ${s} сек`
  const mins = Math.floor(s / 60)
  const remSec = s % 60
  if (mins < 60) return `осталось ${mins} мин ${remSec} сек`
  const hours = Math.floor(mins / 60)
  const remMin = mins % 60
  return `осталось ${hours} ч ${remMin} мин`
}

export function formatDate(unix: number): string {
  if (!unix) return '—'
  return new Date(unix * 1000).toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}
