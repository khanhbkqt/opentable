import { Client } from 'ssh2'
import net from 'net'
import fs from 'fs'
import os from 'os'
import path from 'path'
import crypto from 'crypto'

export interface SshConfig {
  host: string
  port?: number
  username: string
  password?: string
  privateKeyPath?: string
  passphrase?: string
  totpSecret?: string
  forwardAgent?: boolean
  proxyJump?: string
}

function decodeBase32(secret: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const cleaned = secret.replace(/[\s=]+/g, '').toUpperCase()
  const length = Math.floor((cleaned.length * 5) / 8)
  const buffer = Buffer.alloc(length)
  let bits = 0
  let value = 0
  let index = 0

  for (let i = 0; i < cleaned.length; i++) {
    const val = alphabet.indexOf(cleaned[i])
    if (val === -1) continue
    value = (value << 5) | val
    bits += 5
    if (bits >= 8) {
      buffer[index++] = (value >> (bits - 8)) & 255
      bits -= 8
    }
  }
  return buffer
}

export function generateTOTP(secret: string, digits = 6, period = 30): string {
  try {
    const key = decodeBase32(secret)
    const epoch = Math.floor(Date.now() / 1000)
    const counter = Buffer.alloc(8)
    counter.writeUInt32BE(0, 0)
    counter.writeUInt32BE(Math.floor(epoch / period), 4)

    const hmac = crypto.createHmac('sha1', key).update(counter).digest()
    const offset = hmac[hmac.length - 1] & 0xf
    const code =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)

    return (code % Math.pow(10, digits)).toString().padStart(digits, '0')
  } catch (e) {
    console.error('Failed to generate TOTP code:', e)
    return ''
  }
}

export class SshTunnel {
  private sshClient: Client | null = null
  private localServer: net.Server | null = null
  private sockets = new Set<net.Socket>()
  private jumpClients: Client[] = []

  public static onKeyboardPromptHandler: ((prompt: string, callback: (answer: string) => void) => void) | null = null

  async establishTunnel(
    sshConfig: SshConfig,
    dbHost: string,
    dbPort: number
  ): Promise<{ localPort: number; close: () => Promise<void> }> {
    const { parseSshConfig } = require('./sshConfigParser')
    const targetConfig = parseSshConfig(sshConfig.host)

    const mergedTarget = {
      host: targetConfig.host || sshConfig.host,
      port: sshConfig.port || targetConfig.port || 22,
      username: sshConfig.username || targetConfig.username || 'root',
      password: sshConfig.password,
      privateKeyPath: sshConfig.privateKeyPath || targetConfig.privateKeyPath,
      passphrase: sshConfig.passphrase,
      totpSecret: sshConfig.totpSecret || targetConfig.totpSecret,
      forwardAgent: sshConfig.forwardAgent || targetConfig.forwardAgent || false,
      proxyJump: sshConfig.proxyJump || targetConfig.proxyJump
    }

    const setupKeyboardInteractive = (client: Client, config: any) => {
      client.on('keyboard-interactive', (name, instructions, instructionsLang, prompts, finish) => {
        const answers: string[] = []
        let completed = 0

        if (prompts.length === 0) {
          return finish([])
        }

        for (let i = 0; i < prompts.length; i++) {
          const promptText = prompts[i].prompt.toLowerCase()

          if (
            (promptText.includes('verification') ||
              promptText.includes('code') ||
              promptText.includes('otp') ||
              promptText.includes('one-time')) &&
            config.totpSecret
          ) {
            answers[i] = generateTOTP(config.totpSecret)
            completed++
            if (completed === prompts.length) finish(answers)
          } else if (promptText.includes('password') && config.password) {
            answers[i] = config.password
            completed++
            if (completed === prompts.length) finish(answers)
          } else {
            if (SshTunnel.onKeyboardPromptHandler) {
              SshTunnel.onKeyboardPromptHandler(prompts[i].prompt, (val) => {
                answers[i] = val
                completed++
                if (completed === prompts.length) finish(answers)
              })
            } else {
              finish([])
            }
          }
        }
      })

      if (config.forwardAgent) {
        ;(client as any).on('agent', (accept: any, reject: any) => {
          if (!process.env.SSH_AUTH_SOCK) {
            return reject()
          }
          const agentSocket = net.connect(process.env.SSH_AUTH_SOCK)
          agentSocket.on('error', (err: any) => {
            console.error('Local SSH Agent socket error:', err)
            reject()
          })
          accept(agentSocket)
        })
      }
    }

    const connectTunnelClient = async (config: any, parentStream?: any): Promise<Client> => {
      return new Promise((resolve, reject) => {
        const client = new Client()
        client.on('ready', () => resolve(client))
        client.on('error', reject)

        const connSettings: any = {
          host: config.host,
          port: config.port || 22,
          username: config.username || 'root',
          tryKeyboard: true
        }

        if (parentStream) {
          connSettings.sock = parentStream
        }

        if (config.password) {
          connSettings.password = config.password
        } else {
          const keyPath = config.privateKeyPath || path.join(os.homedir(), '.ssh', 'id_rsa')
          if (fs.existsSync(keyPath)) {
            connSettings.privateKey = fs.readFileSync(keyPath)
            if (config.passphrase) {
              connSettings.passphrase = config.passphrase
            }
          } else if (process.env.SSH_AUTH_SOCK) {
            connSettings.agent = process.env.SSH_AUTH_SOCK
          }
        }

        if (config.forwardAgent) {
          connSettings.agentForward = true
        }

        setupKeyboardInteractive(client, config)
        client.connect(connSettings)
      })
    }

    return new Promise(async (resolve, reject) => {
      try {
        const clients: Client[] = []
        const jumps: any[] = []
        let currentJumpHost = mergedTarget.proxyJump

        while (currentJumpHost) {
          const jumpConfig = parseSshConfig(currentJumpHost)
          jumps.unshift(jumpConfig)
          currentJumpHost = jumpConfig.proxyJump
        }

        let activeStream: any = null

        for (const jump of jumps) {
          const client = await connectTunnelClient(jump, activeStream)
          clients.push(client)

          const nextDest = jumps[jumps.indexOf(jump) + 1] || mergedTarget

          activeStream = await new Promise((res, rej) => {
            client.forwardOut(
              '127.0.0.1',
              0,
              nextDest.host,
              nextDest.port || 22,
              (err, stream) => {
                if (err) rej(err)
                else res(stream)
              }
            )
          })
        }

        this.jumpClients = clients
        this.sshClient = await connectTunnelClient(mergedTarget, activeStream)

        this.localServer = net.createServer((socket) => {
          this.sockets.add(socket)
          socket.on('close', () => {
            this.sockets.delete(socket)
          })

          if (!this.sshClient) {
            socket.destroy()
            return
          }

          this.sshClient.forwardOut(
            '127.0.0.1',
            socket.remotePort || 0,
            dbHost,
            dbPort,
            (err, stream) => {
              if (err) {
                console.error('SSH forwardOut error:', err)
                socket.destroy()
                return
              }
              socket.pipe(stream).pipe(socket)

              socket.on('error', () => {
                stream.destroy()
              })
              stream.on('error', () => {
                socket.destroy()
              })
            }
          )
        })

        this.localServer.on('error', (err) => {
          console.error('Local TCP server error in SSH Tunnel:', err)
          this.close().catch(console.error)
        })

        this.localServer.listen(0, '127.0.0.1', () => {
          const address = this.localServer?.address() as net.AddressInfo
          if (address && address.port) {
            resolve({
              localPort: address.port,
              close: () => this.close()
            })
          } else {
            reject(new Error('Failed to retrieve allocated local port from SSH tunnel server'))
          }
        })
      } catch (err) {
        reject(err)
      }
    })
  }

  async close(): Promise<void> {
    for (const socket of this.sockets) {
      socket.destroy()
    }
    this.sockets.clear()

    if (this.sshClient) {
      this.sshClient.end()
      this.sshClient = null
    }

    for (const client of this.jumpClients) {
      client.end()
    }
    this.jumpClients = []

    if (this.localServer) {
      await new Promise<void>((resolve) => {
        this.localServer!.close(() => resolve())
      })
      this.localServer = null
    }
  }
}
