// Capa compartida: reglas de contraseña y helpers visuales reutilizados por las pantallas.
export const strengthFor = (password = '') => {
  let score = 0
  if (password.length >= 8) score++
  if (/[A-Z]/.test(password)) score++
  if (/[0-9]/.test(password)) score++
  if (/[^A-Za-z0-9]/.test(password)) score++
  if (score <= 1) return { label: 'Débil', level: 'weak' }
  if (score <= 3) return { label: 'Intermedia', level: 'medium' }
  return { label: 'Fuerte', level: 'strong' }
}

export const avatarHue = (seed = '') => {
  const hash = Array.from(String(seed)).reduce((acc, char) => acc + char.charCodeAt(0), 0)
  return (hash * 37) % 360
}
