import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { generateTOTP } from '../../../src/main/services/ssh'

describe('ssh TOTP generation', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('generates a 6-digit TOTP code', () => {
    const secret = 'JBSWY3DPEHPK3PXP' // "Hello!" in Base32
    vi.setSystemTime(new Date(1600000000000)) // 2020-09-13
    const code = generateTOTP(secret)
    expect(code).toMatch(/^\d{6}$/)
  })

  it('handles spaces and lowercase letters in base32 secret', () => {
    vi.setSystemTime(new Date(1600000000000))
    const code1 = generateTOTP('jbsw y3dp ehpk 3pxp')
    const code2 = generateTOTP('JBSWY3DPEHPK3PXP')
    expect(code1).toBe(code2)
    expect(code1).not.toBe('')
  })

  it('handles padding characters (=) correctly without trailing null bytes error', () => {
    vi.setSystemTime(new Date(1600000000000))
    const code1 = generateTOTP('JBSWY3DPEHPK3PXP===')
    const code2 = generateTOTP('JBSWY3DPEHPK3PXP')
    expect(code1).toBe(code2)
    expect(code1).not.toBe('')
  })
})
