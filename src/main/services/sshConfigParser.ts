import fs from 'fs'
import path from 'path'
import os from 'os'

export interface ResolvedSshConfig {
  host: string
  port?: number
  username?: string
  privateKeyPath?: string
  proxyJump?: string
  forwardAgent?: boolean
}

export function parseSshConfig(alias: string): ResolvedSshConfig {
  const configPath = path.join(os.homedir(), '.ssh', 'config')
  const result: ResolvedSshConfig = { host: alias }

  if (!fs.existsSync(configPath)) {
    return result
  }

  try {
    const content = fs.readFileSync(configPath, 'utf8')
    const lines = content.split(/\r?\n/)
    let inMatchingHost = false
    let hasHostName = false

    for (let line of lines) {
      line = line.trim()
      if (!line || line.startsWith('#')) continue

      const parts = line.split(/\s+/)
      const directive = parts[0].toLowerCase()
      const val = parts.slice(1).join(' ').replace(/^"(.*)"$/, '$1') // Strip quotes

      if (directive === 'host') {
        const hosts = parts.slice(1)
        inMatchingHost = hosts.some(h => matchHostPattern(alias, h))
        continue
      }

      if (inMatchingHost) {
        if (directive === 'hostname' && !hasHostName) {
          result.host = val
          hasHostName = true
        }
        else if (directive === 'user' && result.username === undefined) result.username = val
        else if (directive === 'port' && result.port === undefined) result.port = parseInt(val, 10)
        else if (directive === 'identityfile' && result.privateKeyPath === undefined) {
          result.privateKeyPath = val.startsWith('~') 
            ? path.join(os.homedir(), val.slice(1)) 
            : path.resolve(val)
        }
        else if (directive === 'proxyjump' && result.proxyJump === undefined) result.proxyJump = val
        else if (directive === 'forwardagent' && result.forwardAgent === undefined) result.forwardAgent = val.toLowerCase() === 'yes'
      }
    }
  } catch (err) {
    console.error('Failed to parse ~/.ssh/config:', err)
  }

  return result
}

function matchHostPattern(alias: string, pattern: string): boolean {
  if (pattern === '*') return true
  const regexPattern = pattern
    .replace(/\./g, '\\.')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.')
  return new RegExp(`^${regexPattern}$`).test(alias)
}
