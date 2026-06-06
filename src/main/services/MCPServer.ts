import http from 'http'
import url from 'url'
import readline from 'readline'
import crypto from 'crypto'
import { TOOLS, callTool } from './toolExecutor'
import { keychain } from './keychain'

export class MCPServer {
  private stdioMode = false
  private server: http.Server | null = null
  private activePort = 8000
  private bearerToken = ''
  private clients = new Map<string, http.ServerResponse>()
  private requestTimestamps = new Map<string, number[]>()

  constructor() {
    this.stdioMode = process.argv.includes('--mcp')
    if (this.stdioMode) {
      this.redirectLogsToStderr()
    }
  }

  private redirectLogsToStderr() {
    console.log = (...args: any[]) => {
      process.stderr.write(args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ') + '\n')
    }
    console.info = console.log
    console.warn = (...args: any[]) => {
      process.stderr.write('WARN: ' + args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ') + '\n')
    }
    console.error = (...args: any[]) => {
      process.stderr.write('ERROR: ' + args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ') + '\n')
    }
  }

  public async start() {
    this.bearerToken = await keychain.getPassword('OpenTable', 'mcpBearerToken') || ''
    if (!this.bearerToken) {
      this.bearerToken = crypto.randomBytes(16).toString('hex')
      await keychain.setPassword('OpenTable', 'mcpBearerToken', this.bearerToken)
    }

    if (this.stdioMode) {
      console.warn('Starting MCP Server in Stdio mode...')
      this.startStdio()
    } else {
      console.warn('Starting MCP Server in SSE mode...')
      await this.startSse()
    }
  }

  private startStdio() {
    const rl = readline.createInterface({
      input: process.stdin,
      output: new (require('stream').Writable)({
        write(_chunk: any, _encoding: any, callback: any) {
          callback()
        }
      }),
      terminal: false
    })

    rl.on('line', async (line) => {
      if (!line.trim()) return
      try {
        const request = JSON.parse(line)
        const response = await this.handleJsonRpcRequest(request, 'stdio')
        process.stdout.write(JSON.stringify(response) + '\n')
      } catch (e) {
        const errResp = {
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Parse error' }
        }
        process.stdout.write(JSON.stringify(errResp) + '\n')
      }
    })
  }

  private startSse(): Promise<void> {
    return new Promise((resolve) => {
      const tryPort = (port: number) => {
        const server = http.createServer((req, res) => {
          this.handleHttpRequest(req, res)
        })

        server.on('error', (err: any) => {
          if (err.code === 'EADDRINUSE') {
            console.warn(`Port ${port} in use, scanning port ${port + 1}...`)
            tryPort(port + 1)
          } else {
            console.error('SSE Server error:', err)
            resolve()
          }
        })

        server.listen(port, '127.0.0.1', () => {
          this.server = server
          this.activePort = port
          console.warn(`MCP SSE Server listening on http://127.0.0.1:${port}`)
          console.warn(`Security Token: ${this.bearerToken}`)
          resolve()
        })
      }

      tryPort(8000)
    })
  }

  public getActivePort(): number {
    return this.activePort
  }

  public getBearerToken(): string {
    return this.bearerToken
  }

  private handleHttpRequest(req: http.IncomingMessage, res: http.ServerResponse) {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'OPTIONS, POST, GET',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400'
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, headers)
      res.end()
      return
    }

    const authHeader = req.headers['authorization']
    let reqToken = ''
    if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      reqToken = authHeader.substring(7)
    } else {
      const parsedUrl = url.parse(req.url || '', true)
      reqToken = (parsedUrl.query.token as string) || ''
    }

    if (reqToken !== this.bearerToken) {
      res.writeHead(401, { ...headers, 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Unauthorized' }))
      return
    }

    const parsedUrl = url.parse(req.url || '', true)
    const pathname = parsedUrl.pathname

    if (req.method === 'GET' && pathname === '/sse') {
      res.writeHead(200, {
        ...headers,
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive'
      })

      const connectionId = crypto.randomBytes(8).toString('hex')
      this.clients.set(connectionId, res)

      res.write(`event: endpoint\ndata: /message?connectionId=${connectionId}\n\n`)

      req.on('close', () => {
        this.clients.delete(connectionId)
        this.requestTimestamps.delete(connectionId)
      })
      return
    }

    if (req.method === 'POST' && pathname === '/message') {
      const connectionId = (parsedUrl.query.connectionId as string) || ''
      let body = ''
      req.on('data', chunk => {
        body += chunk
      })
      req.on('end', async () => {
        try {
          const request = JSON.parse(body)
          const response = await this.handleJsonRpcRequest(request, connectionId)

          const clientRes = this.clients.get(connectionId)
          if (clientRes) {
            clientRes.write(`event: message\ndata: ${JSON.stringify(response)}\n\n`)
            res.writeHead(200, { ...headers, 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ success: true }))
          } else {
            res.writeHead(400, { ...headers, 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'SSE connection not found' }))
          }
        } catch (err) {
          res.writeHead(400, { ...headers, 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Bad Request' }))
        }
      })
      return
    }

    res.writeHead(404, headers)
    res.end('Not Found')
  }

  private checkRateLimit(clientId: string): boolean {
    const now = Date.now()
    const times = this.requestTimestamps.get(clientId) || []
    const recent = times.filter(t => now - t < 60000)
    if (recent.length >= 30) {
      return false
    }
    recent.push(now)
    this.requestTimestamps.set(clientId, recent)
    return true
  }

  private async handleJsonRpcRequest(request: any, clientId: string): Promise<any> {
    if (!this.checkRateLimit(clientId)) {
      return {
        jsonrpc: '2.0',
        id: request.id || null,
        error: { code: -32000, message: 'Rate limit exceeded (max 30 requests/min)' }
      }
    }

    const { id, method, params } = request
    if (method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          tools: TOOLS
        }
      }
    }

    if (method === 'tools/call') {
      const { name, arguments: args } = params || {}
      try {
        const result = await callTool(name, args)
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: typeof result === 'string' ? result : JSON.stringify(result, null, 2)
              }
            ]
          }
        }
      } catch (err: any) {
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32603,
            message: err.message || String(err)
          }
        }
      }
    }

    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: 'Method not found' }
    }
  }
}
