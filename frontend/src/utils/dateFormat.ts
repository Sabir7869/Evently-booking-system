function padTwo(value: number): string {
  return String(value).padStart(2, '0')
}

export function toDateTimeLocalInput(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  const year = date.getFullYear()
  const month = padTwo(date.getMonth() + 1)
  const day = padTwo(date.getDate())
  const hours = padTwo(date.getHours())
  const minutes = padTwo(date.getMinutes())
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

export function toUtcIsoString(localValue: string): string | null {
  const parsed = new Date(localValue)
  if (Number.isNaN(parsed.getTime())) {
    return null
  }
  return parsed.toISOString()
}

export function formatEventDateTime(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) {
    return isoString
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}
