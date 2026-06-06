import { useState, useEffect } from 'react'
import { ChatMessage } from '../../shared/types'
import { useUIStore } from '../stores/useUIStore'
import { useTabStore } from '../stores/useTabStore'
import { useConnectionStore } from '../stores/useConnectionStore'

export function useAIAssistant() {
  const { tabs, activeTabId } = useTabStore()
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0]
  const { activeConnectionId } = useConnectionStore()

  const {
    openaiKey,
    setOpenaiKey,
    anthropicKey,
    setAnthropicKey,
    geminiKey,
    setGeminiKey,
    aiProvider,
    setAiProvider,
    aiModel,
    setAiModel,
    aiCustomEndpoint,
    setAiCustomEndpoint,
    aiCustomKey,
    setAiCustomKey,
  } = useUIStore()

  // Local AI State
  const [aiInput, setAiInput] = useState<string>('')
  const [aiMessages, setAiMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant' as const,
      content:
        'Hello! I can explain queries, suggest optimizations, or chat about databases.',
    },
  ])

  useEffect(() => {
    if (!window.mcp) return

    const unsubscribe = window.mcp.onRequestApproval((req: any) => {
      if (!req.isAiChat) return // Skip global external MCP requests

      setAiMessages((prev) => [
        ...prev,
        {
          role: 'assistant' as const,
          content: '',
          approvalRequest: {
            requestId: req.requestId,
            toolName: req.toolName,
            detail: req.detail,
            status: 'pending',
          },
        },
      ])
    })

    return () => unsubscribe()
  }, [])

  const handleApproveInline = (requestId: string) => {
    if (window.mcp) {
      window.mcp.approve(requestId)
      setAiMessages((prev) =>
        prev.map((msg) =>
          msg.approvalRequest?.requestId === requestId
            ? {
                ...msg,
                approvalRequest: { ...msg.approvalRequest, status: 'approved' as const },
              }
            : msg
        )
      )
    }
  }

  const handleDenyInline = (requestId: string) => {
    if (window.mcp) {
      window.mcp.deny(requestId)
      setAiMessages((prev) =>
        prev.map((msg) =>
          msg.approvalRequest?.requestId === requestId
            ? {
                ...msg,
                approvalRequest: { ...msg.approvalRequest, status: 'denied' as const },
              }
            : msg
        )
      )
    }
  }

  const getActiveKey = () => {
    if (aiProvider === 'OpenAI') return openaiKey
    if (aiProvider === 'Anthropic') return anthropicKey
    if (aiProvider === 'Google') return geminiKey
    if (aiProvider === 'Custom') return aiCustomKey
    return ''
  }

  const handleAiChat = async () => {
    if (!aiInput.trim()) return
    const userMsg: ChatMessage = { role: 'user' as const, content: aiInput }
    const updatedMessages = [...aiMessages, userMsg]
    setAiMessages(updatedMessages)
    setAiInput('')

    const activeKey = getActiveKey()

    try {
      const response = await window.ai.chat(updatedMessages, {
        provider: aiProvider,
        model: aiModel,
        apiKey: activeKey,
        endpoint: aiProvider === 'Custom' ? aiCustomEndpoint : undefined,
        activeConnectionId: activeConnectionId || undefined,
      })
      setAiMessages((prev) => [
        ...prev,
        { role: 'assistant' as const, content: response.message },
      ])
    } catch (e: any) {
      setAiMessages((prev) => [
        ...prev,
        { role: 'assistant' as const, content: `Error: ${e.message}` },
      ])
    }
  }

  const handleAiExplain = async () => {
    const activeKey = getActiveKey()

    try {
      const response = await window.ai.explainQuery(
        activeTab.query,
        'production',
        {
          provider: aiProvider,
          model: aiModel,
          apiKey: activeKey,
          endpoint: aiProvider === 'Custom' ? aiCustomEndpoint : undefined,
          activeConnectionId: activeConnectionId || undefined,
        }
      )
      setAiMessages((prev) => [
        ...prev,
        {
          role: 'assistant' as const,
          content: `**Query Explanation:**\n${response.explanation}`,
        },
      ])
    } catch (e: any) {
      setAiMessages((prev) => [
        ...prev,
        { role: 'assistant' as const, content: `Error: ${e.message}` },
      ])
    }
  }

  const handleAiOptimize = async () => {
    const userMsg: ChatMessage = {
      role: 'user' as const,
      content: `Optimize this query: ${activeTab.query}`,
    }
    const updatedMessages = [...aiMessages, userMsg]
    setAiMessages(updatedMessages)

    const activeKey = getActiveKey()

    try {
      const response = await window.ai.chat([userMsg], {
        provider: aiProvider,
        model: aiModel,
        apiKey: activeKey,
        endpoint: aiProvider === 'Custom' ? aiCustomEndpoint : undefined,
        activeConnectionId: activeConnectionId || undefined,
      })
      setAiMessages((prev) => [
        ...prev,
        { role: 'assistant' as const, content: response.message },
      ])
    } catch (e: any) {
      setAiMessages((prev) => [
        ...prev,
        { role: 'assistant' as const, content: `Error: ${e.message}` },
      ])
    }
  }

  return {
    aiProvider,
    setAiProvider,
    aiModel,
    setAiModel,
    aiApiKey: getActiveKey(),
    setAiApiKey: (key: string) => {
      if (aiProvider === 'OpenAI') setOpenaiKey(key)
      else if (aiProvider === 'Anthropic') setAnthropicKey(key)
      else if (aiProvider === 'Google') setGeminiKey(key)
      else if (aiProvider === 'Custom') setAiCustomKey(key)
    },
    aiCustomEndpoint,
    setAiCustomEndpoint,
    aiCustomKey,
    setAiCustomKey,
    aiInput,
    setAiInput,
    aiMessages,
    setAiMessages,
    handleAiChat,
    handleAiExplain,
    handleAiOptimize,
    handleApproveInline,
    handleDenyInline,
    openaiKey,
    setOpenaiKey,
    anthropicKey,
    setAnthropicKey,
    geminiKey,
    setGeminiKey,
  }
}
