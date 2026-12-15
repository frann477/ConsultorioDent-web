import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Carga variables desde .env (carpeta backend/ o raíz) sin sobrescribir las ya definidas.
for (const envPath of [join(process.cwd(), '.env'), join(process.cwd(), '..', '.env')]) {
  if (!existsSync(envPath)) continue
  const lines = readFileSync(envPath, 'utf8').split(/\r?\n/)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const separatorIndex = line.indexOf('=')
    if (separatorIndex <= 0) continue
    const key = line.slice(0, separatorIndex).trim()
    let value = line.slice(separatorIndex + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) {
      process.env[key] = value
    }
  }
}
