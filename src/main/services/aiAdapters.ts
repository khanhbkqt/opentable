import { ChatMessage, AIConfig } from '../../shared/types'

export interface ToolCall {
  id: string;
  name: string;
  arguments: any;
}

export interface AIAdapter {
  translateTools(tools: any[]): any[];
  formatInitialMessages(messages: ChatMessage[], systemPrompt?: string): any[];
  buildRequestPayload(formattedMessages: any[], translatedTools: any[], config: AIConfig, systemPrompt?: string): any;
  parseResponse(response: any): { text?: string; toolCalls?: ToolCall[]; rawMessage?: any };
  appendToolResponse(formattedMessages: any[], toolCalls: ToolCall[], toolResults: any[]): void;
}

class OpenAIAdapter implements AIAdapter {
  translateTools(tools: any[]): any[] {
    return tools.map(t => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.inputSchema
      }
    }))
  }

  formatInitialMessages(messages: ChatMessage[], systemPrompt?: string): any[] {
    const formatted: any[] = []
    if (systemPrompt) {
      formatted.push({ role: 'system', content: systemPrompt })
    }
    for (const msg of messages) {
      // Do not add system message again if already injected
      if (msg.role === 'system' && systemPrompt) continue
      formatted.push({ role: msg.role, content: msg.content })
    }
    return formatted
  }

  buildRequestPayload(formattedMessages: any[], translatedTools: any[], config: AIConfig, _systemPrompt?: string): any {
    const payload: any = {
      model: config.model || 'gpt-4o',
      messages: formattedMessages
    }
    if (translatedTools && translatedTools.length > 0) {
      payload.tools = translatedTools
      payload.tool_choice = 'auto'
    }
    return payload
  }

  parseResponse(response: any): { text?: string; toolCalls?: ToolCall[]; rawMessage?: any } {
    const choice = response?.choices?.[0]
    const message = choice?.message
    if (message?.tool_calls && message.tool_calls.length > 0) {
      const toolCalls: ToolCall[] = message.tool_calls.map((tc: any) => {
        let parsedArgs = {}
        try {
          parsedArgs = typeof tc.function.arguments === 'string' 
            ? JSON.parse(tc.function.arguments) 
            : tc.function.arguments
        } catch (e) {}
        return {
          id: tc.id,
          name: tc.function.name,
          arguments: parsedArgs
        }
      })
      return { toolCalls, rawMessage: message }
    }
    return { text: message?.content || '' }
  }

  appendToolResponse(formattedMessages: any[], toolCalls: ToolCall[], toolResults: any[]): void {
    // 1. First, verify if the raw assistant message containing the tool calls is already appended
    const lastMsg = formattedMessages[formattedMessages.length - 1]
    const alreadyAppended = lastMsg?.role === 'assistant' && lastMsg?.tool_calls
    
    // If we have a rawMessage, it is passed and should be appended
    // In our loop, we'll append the assistant message before calling appendToolResponse
    
    // 2. Append tool results
    for (let i = 0; i < toolCalls.length; i++) {
      const toolCall = toolCalls[i]
      const result = toolResults[i]
      formattedMessages.push({
        role: 'tool',
        tool_call_id: toolCall.id,
        name: toolCall.name,
        content: typeof result === 'string' ? result : JSON.stringify(result)
      })
    }
  }
}

class AnthropicAdapter implements AIAdapter {
  translateTools(tools: any[]): any[] {
    return tools.map(t => ({
      name: t.name,
      description: t.description,
      input_schema: t.inputSchema
    }))
  }

  formatInitialMessages(messages: ChatMessage[], _systemPrompt?: string): any[] {
    // Anthropic system prompt is passed as top-level parameter
    return messages
      .filter(msg => msg.role !== 'system')
      .map(msg => ({
        role: msg.role === 'assistant' ? 'assistant' : 'user',
        content: msg.content
      }))
  }

  buildRequestPayload(formattedMessages: any[], translatedTools: any[], config: AIConfig, systemPrompt?: string): any {
    const payload: any = {
      model: config.model || 'claude-3-5-sonnet-20240620',
      max_tokens: 2048,
      messages: formattedMessages
    }
    if (systemPrompt) {
      payload.system = systemPrompt
    }
    if (translatedTools && translatedTools.length > 0) {
      payload.tools = translatedTools
    }
    return payload
  }

  parseResponse(response: any): { text?: string; toolCalls?: ToolCall[]; rawMessage?: any } {
    const content = response?.content || []
    const toolUseBlocks = content.filter((c: any) => c.type === 'tool_use')
    
    if (toolUseBlocks.length > 0) {
      const toolCalls: ToolCall[] = toolUseBlocks.map((c: any) => ({
        id: c.id,
        name: c.name,
        arguments: c.input
      }))
      return { toolCalls, rawMessage: { role: 'assistant', content } }
    }
    
    const textBlock = content.find((c: any) => c.type === 'text')
    return { text: textBlock?.text || '' }
  }

  appendToolResponse(formattedMessages: any[], toolCalls: ToolCall[], toolResults: any[]): void {
    const contentParts = toolCalls.map((tc, idx) => ({
      type: 'tool_result' as const,
      tool_use_id: tc.id,
      content: typeof toolResults[idx] === 'string' ? toolResults[idx] : JSON.stringify(toolResults[idx])
    }))

    formattedMessages.push({
      role: 'user',
      content: contentParts
    })
  }
}

class GoogleGeminiAdapter implements AIAdapter {
  translateTools(tools: any[]): any[] {
    return tools.map(t => ({
      name: t.name,
      description: t.description,
      parameters: t.inputSchema
    }))
  }

  formatInitialMessages(messages: ChatMessage[], systemPrompt?: string): any[] {
    const formatted: any[] = []
    
    // System instruction is handled via a different field in Gemini API,
    // but we can append it as a user message or handle it at payload build time.
    for (const msg of messages) {
      if (msg.role === 'system') continue
      formatted.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }]
      })
    }
    return formatted
  }

  buildRequestPayload(formattedMessages: any[], translatedTools: any[], config: AIConfig, systemPrompt?: string): any {
    const payload: any = {
      contents: formattedMessages
    }
    if (systemPrompt) {
      payload.systemInstruction = {
        parts: [{ text: systemPrompt }]
      }
    }
    if (translatedTools && translatedTools.length > 0) {
      payload.tools = [{
        functionDeclarations: translatedTools
      }]
    }
    return payload
  }

  parseResponse(response: any): { text?: string; toolCalls?: ToolCall[]; rawMessage?: any } {
    const candidate = response?.candidates?.[0]
    const content = candidate?.content
    const parts = content?.parts || []
    
    const functionCallParts = parts.filter((p: any) => p.functionCall)
    if (functionCallParts.length > 0) {
      const toolCalls: ToolCall[] = functionCallParts.map((p: any) => ({
        id: p.functionCall.name, // Gemini functionCall doesn't have an ID, we use name as ID
        name: p.functionCall.name,
        arguments: p.functionCall.args
      }))
      return { toolCalls, rawMessage: content }
    }
    
    return { text: parts[0]?.text || '' }
  }

  appendToolResponse(formattedMessages: any[], toolCalls: ToolCall[], toolResults: any[]): void {
    const parts = toolCalls.map((tc, idx) => ({
      functionResponse: {
        name: tc.name,
        response: {
          name: tc.name,
          content: toolResults[idx]
        }
      }
    }))
    
    formattedMessages.push({
      role: 'user',
      parts
    })
  }
}

export class AIAdapterFactory {
  static getAdapter(provider: string): AIAdapter {
    const prov = provider.toLowerCase()
    switch (prov) {
      case 'openai':
      case 'ollama':
      case 'custom':
        return new OpenAIAdapter()
      case 'anthropic':
        return new AnthropicAdapter()
      case 'google':
        return new GoogleGeminiAdapter()
      default:
        throw new Error(`Unsupported AI provider adapter: ${provider}`)
    }
  }
}
