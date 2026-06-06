import { describe, it, expect, vi, afterEach } from 'vitest'
import fs from 'fs'
import { parseSshConfig } from '../../../src/main/services/sshConfigParser'

describe('sshConfigParser parseSshConfig', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns default config if file does not exist', () => {
    vi.spyOn(fs, 'existsSync').mockReturnValue(false)
    const result = parseSshConfig('my-alias')
    expect(result).toEqual({ host: 'my-alias' })
  })

  it('parses host config options and enforces first-match precedence', () => {
    vi.spyOn(fs, 'existsSync').mockReturnValue(true)
    const configContent = `
Host prod-db
  HostName 10.0.0.5
  User postgres_prod
  Port 5432
  IdentityFile ~/.ssh/id_prod

Host *
  User default_user
  Port 2222
`
    vi.spyOn(fs, 'readFileSync').mockReturnValue(configContent)

    const result = parseSshConfig('prod-db')
    expect(result.host).toBe('10.0.0.5')
    expect(result.username).toBe('postgres_prod') // specific overrides broad Host *
    expect(result.port).toBe(5432) // specific overrides broad Host *
    expect(result.privateKeyPath).toContain('id_prod')
  })

  it('matches wildcards correctly', () => {
    vi.spyOn(fs, 'existsSync').mockReturnValue(true)
    const configContent = `
Host *.myorg.com
  User org_user
`
    vi.spyOn(fs, 'readFileSync').mockReturnValue(configContent)

    const result = parseSshConfig('db.myorg.com')
    expect(result.username).toBe('org_user')
  })
})
