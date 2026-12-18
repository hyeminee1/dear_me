const millisecondsPerDay = 86400000

export function getDaysUntilDate(dateValue, nowTimestamp = Date.now()) {
  const target = new Date(dateValue)
  const now = new Date(nowTimestamp)
  const targetDay = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate())
  const currentDay = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())

  return Math.round((targetDay - currentDay) / millisecondsPerDay)
}

export function getDdayLabel(dateValue, nowTimestamp = Date.now()) {
  const days = getDaysUntilDate(dateValue, nowTimestamp)
  return days <= 0 ? '개봉 가능' : `D-${days}`
}
