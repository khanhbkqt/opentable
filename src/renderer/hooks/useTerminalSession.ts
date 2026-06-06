import { useState, useEffect } from 'react'

export function useTerminalSession() {
  const [terminalSessionId, setTerminalSessionId] = useState<string>('')
  const [terminalLogs, setTerminalLogs] = useState<string[]>([])
  const [terminalInput, setTerminalInput] = useState<string>('')

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | null = null
    let createdSessionId = ''

    window.terminal.createSession({ cols: 80, rows: 24 }).then((res) => {
      if (!active) {
        window.terminal.closeSession(res.sessionId)
        return
      }
      createdSessionId = res.sessionId
      setTerminalSessionId(res.sessionId)
      unsubscribe = window.terminal.onData(res.sessionId, (data) => {
        if (active) {
          setTerminalLogs((prev) => [...prev, data])
        }
      })
    })

    return () => {
      active = false
      if (unsubscribe) {
        unsubscribe()
      }
      if (createdSessionId) {
        window.terminal.closeSession(createdSessionId)
      }
    }
  }, [])

  const executeTerminalCommand = () => {
    if (!terminalInput || !terminalSessionId) return

    // Append prompt and command to display
    setTerminalLogs((prev) => [...prev, `\r\n$ ${terminalInput}\r\n`])

    // Call main process shell writer
    if (terminalInput.trim() === 'clear') {
      setTerminalLogs([])
    } else {
      window.terminal.write(terminalSessionId, terminalInput + '\r')
    }
    setTerminalInput('')
  }

  return {
    terminalSessionId,
    terminalLogs,
    terminalInput,
    setTerminalInput,
    executeTerminalCommand,
  }
}
