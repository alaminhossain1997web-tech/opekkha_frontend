export function getApiError(error) {
  if (error?.status === 'FETCH_ERROR') return 'Could not reach the Opekkha backend. Check the API URL and network.'
  if (error?.status === 401) return 'Your session has expired. Sign in again to continue.'
  if (error?.status === 403) return 'The backend denied this operation for this account.'
  return error?.data?.message || 'The request failed. Please try again.'
}

export function displayId(value) {
  if (value == null) return '—'
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  return value._id || value.id || value.name || '—'
}

export function displayDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString()
}

export function formatMoney(value) {
  return value == null ? '—' : `৳${Number(value).toLocaleString()}`
}

export function coordinatesText(location) {
  const coordinates = location?.coordinates
  return Array.isArray(coordinates) && coordinates.length >= 2
    ? `${coordinates[0]}, ${coordinates[1]} ([longitude, latitude])`
    : 'No coordinates reported'
}
