const normalizeApiBaseUrl = (value) => {
  const baseUrl = value.trim().replace(/\/+$/, '')
  if (!baseUrl) return '/api'
  if (/\/api$/i.test(baseUrl)) return baseUrl.replace(/\/api$/i, '/api')
  return `${baseUrl}/api`
}

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim()
const API_URL = configuredApiUrl ? normalizeApiBaseUrl(configuredApiUrl) : '/api'

// Capa de acceso a datos del frontend: centraliza HTTP, sesión y respuestas de la API.
export async function apiRequest(path, { token, ...options } = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })

  if (!response.ok) {
    let message = `La solicitud falló (${response.status}).`
    try {
      const body = await response.json()
      if (body.message) message = Array.isArray(body.message) ? body.message.join(' ') : body.message
    } catch {
      // The response body may be empty for network or proxy errors.
    }
    throw new Error(message)
  }

  if (response.status === 204) return null
  const contentType = response.headers.get('content-type') || ''
  return contentType.includes('application/pdf') ? response.blob() : response.json()
}
