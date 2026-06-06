import { ChatMessage, AIConfig } from '../../shared/types';
import { dbGetConfig } from '../drivers';
import { TOOLS, callTool } from './toolExecutor';
import { AIAdapterFactory } from './aiAdapters';
import { getActiveMockState } from '../mocks';

export class AiClient {
  async chat(messages: ChatMessage[], config: AIConfig): Promise<{ message: string }> {
    const adapter = AIAdapterFactory.getAdapter(config.provider);

    // 1. Setup system instructions with active database details if activeConnectionId is provided
    let systemPrompt = `You are a database expert. You help the user understand, optimize, and manage their databases.
You have access to a set of database connection, schema, and query tools. Use them to answer questions.
When calling database tools, please ensure you use the active connection ID context provided below.`;

    if (config.activeConnectionId) {
      const connConfig = dbGetConfig(config.activeConnectionId);
      if (connConfig) {
        systemPrompt += `\n\nActive Connection Context:
- Connection ID: ${config.activeConnectionId}
- Database Type: ${connConfig.type}
- Database Name: ${connConfig.database || 'default'}
- Host: ${connConfig.host || 'localhost'}`;
      }
    }

    const formattedMessages = adapter.formatInitialMessages(messages, systemPrompt);
    const translatedTools = adapter.translateTools(TOOLS);

    let iterations = 0;
    const maxIterations = 10;
    const toolsExecuted: string[] = [];

    while (iterations < maxIterations) {
      iterations++;
      const payload = adapter.buildRequestPayload(formattedMessages, translatedTools, config, systemPrompt);
      const rawResponse = await this.callProviderApi(payload, config);
      const parsed = adapter.parseResponse(rawResponse);

      if (parsed.toolCalls && parsed.toolCalls.length > 0) {
        // Append assistant's tool-use message to the history
        if (parsed.rawMessage) {
          formattedMessages.push(parsed.rawMessage);
        }

        // Execute all tool calls
        const results: any[] = [];
        for (const tc of parsed.toolCalls) {
          toolsExecuted.push(tc.name);
          // Auto-inject activeConnectionId if the tool requires connectionId and none was provided
          if (config.activeConnectionId) {
            if (!tc.arguments) tc.arguments = {};
            if (tc.arguments.connectionId === undefined || tc.arguments.connectionId === '') {
              tc.arguments.connectionId = config.activeConnectionId;
            }
          }

          try {
            const result = await callTool(tc.name, tc.arguments, { isAiChat: true });
            results.push(result);
          } catch (e: any) {
            results.push({ error: e.message || String(e) });
          }
        }

        // Append tool results to message list
        adapter.appendToolResponse(formattedMessages, parsed.toolCalls, results);
      } else {
        let finalMessage = parsed.text || '';
        if (toolsExecuted.length > 0) {
          const toolPrefix = toolsExecuted.map(name => `[Tool Use: ${name}]`).join('\n') + '\n';
          finalMessage = toolPrefix + finalMessage;
        }
        return { message: finalMessage };
      }
    }

    throw new Error('AI Chat exceeded maximum tool execution loop iterations');
  }

  async explainQuery(query: string, schema: string, config: AIConfig): Promise<{ explanation: string }> {
    const systemPrompt = `You are a database expert. Explain the following SQL query clearly and concisely, referencing the provided table schema. Keep your response professional and focused on performance and behavior.`;
    const userPrompt = `Schema:\n${schema}\n\nQuery:\n${query}`;

    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ];

    const result = await this.chat(messages, config);
    return { explanation: result.message };
  }

  private async callProviderApi(payload: any, config: AIConfig): Promise<any> {
    const provider = config.provider.toLowerCase();

    if (process.env.TEST_MODE === 'true') {
      const activeState = getActiveMockState();
      if (activeState.ai.shouldFail) {
        throw new Error(activeState.ai.errorMessage);
      }

      const messages = payload.messages || [];
      const lastUserMsg = messages.filter((m: any) => m.role === 'user').pop();
      const lastUserText = lastUserMsg ? (typeof lastUserMsg.content === 'string' ? lastUserMsg.content : JSON.stringify(lastUserMsg.content)) : '';
      
      const hasToolResult = messages.some((m: any) => 
        m.role === 'tool' || 
        (m.role === 'user' && Array.isArray(m.content) && m.content.some((c: any) => c.type === 'tool_result')) ||
        (m.parts && m.parts.some((p: any) => p.functionResponse))
      );

      if (lastUserText.toLowerCase().includes('list tables')) {
        if (!hasToolResult) {
          if (provider === 'openai' || provider === 'custom' || provider === 'ollama') {
            return {
              choices: [{
                message: {
                  role: 'assistant',
                  tool_calls: [{
                    id: 'call_list_tables',
                    type: 'function',
                    function: { name: 'list_tables', arguments: '{}' }
                  }]
                }
              }]
            };
          } else if (provider === 'anthropic') {
            return {
              content: [{
                id: 'call_list_tables',
                type: 'tool_use',
                name: 'list_tables',
                input: {}
              }]
            };
          } else if (provider === 'google') {
            return {
              candidates: [{
                content: {
                  role: 'model',
                  parts: [{
                    functionCall: { name: 'list_tables', args: {} }
                  }]
                }
              }]
            };
          }
        } else {
          if (provider === 'openai' || provider === 'custom' || provider === 'ollama') {
            return {
              choices: [{
                message: { role: 'assistant', content: 'Here are the tables: users, products.' }
              }]
            };
          } else if (provider === 'anthropic') {
            return {
              content: [{ type: 'text', text: 'Here are the tables: users, products.' }]
            };
          } else if (provider === 'google') {
            return {
              candidates: [{
                content: {
                  role: 'model',
                  parts: [{ text: 'Here are the tables: users, products.' }]
                }
              }]
            };
          }
        }
      }

      if (lastUserText.toLowerCase().includes('delete users')) {
        if (!hasToolResult) {
          if (provider === 'openai' || provider === 'custom' || provider === 'ollama') {
            return {
              choices: [{
                message: {
                  role: 'assistant',
                  tool_calls: [{
                    id: 'call_delete_users',
                    type: 'function',
                    function: { name: 'delete_row', arguments: JSON.stringify({ connectionId: 'conn_123', table: 'users', where: { id: 1 } }) }
                  }]
                }
              }]
            };
          } else if (provider === 'anthropic') {
            return {
              content: [{
                id: 'call_delete_users',
                type: 'tool_use',
                name: 'delete_row',
                input: { connectionId: 'conn_123', table: 'users', where: { id: 1 } }
              }]
            };
          } else if (provider === 'google') {
            return {
              candidates: [{
                content: {
                  role: 'model',
                  parts: [{
                    functionCall: { name: 'delete_row', args: { connectionId: 'conn_123', table: 'users', where: { id: 1 } } }
                  }]
                }
              }]
            };
          }
        } else {
          if (provider === 'openai' || provider === 'custom' || provider === 'ollama') {
            return {
              choices: [{
                message: { role: 'assistant', content: 'Row deleted successfully.' }
              }]
            };
          } else if (provider === 'anthropic') {
            return {
              content: [{ type: 'text', text: 'Row deleted successfully.' }]
            };
          } else if (provider === 'google') {
            return {
              candidates: [{
                content: {
                  role: 'model',
                  parts: [{ text: 'Row deleted successfully.' }]
                }
              }]
            };
          }
        }
      }

      // Default fallback mock response when in TEST_MODE
      const text = activeState.ai.responseOverride || `Mock response using ${config.provider} (${config.model || 'default'}): Hello! Let me know how I can help with your database queries.`;
      if (provider === 'openai' || provider === 'custom' || provider === 'ollama') {
        return {
          choices: [{
            message: { role: 'assistant', content: text }
          }]
        };
      } else if (provider === 'anthropic') {
        return {
          content: [{ type: 'text', text }]
        };
      } else if (provider === 'google') {
        return {
          candidates: [{
            content: {
              role: 'model',
              parts: [{ text }]
            }
          }]
        };
      }
    }

    switch (provider) {
      case 'openai': {
        if (!config.apiKey) throw new Error('API key is required for OpenAI');
        try {
          const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${config.apiKey}`
            },
            body: JSON.stringify(payload)
          });
          if (!response.ok) {
            const errText = await response.text();
            throw new Error(`OpenAI API request failed: Status ${response.status} - ${errText}`);
          }
          return response.json();
        } catch (e: any) {
          if (e.message?.includes('fetch failed') || e.code === 'ECONNREFUSED' || e.message?.includes('connect') || e.message?.includes('unreachable')) {
            throw new Error('OpenAI is unreachable. Please check your internet connection.');
          }
          throw e;
        }
      }

      case 'anthropic': {
        if (!config.apiKey) throw new Error('API key is required for Anthropic');
        try {
          const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': config.apiKey,
              'anthropic-version': '2023-06-01'
            },
            body: JSON.stringify(payload)
          });
          if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Anthropic API request failed: Status ${response.status} - ${errText}`);
          }
          return response.json();
        } catch (e: any) {
          if (e.message?.includes('fetch failed') || e.code === 'ECONNREFUSED' || e.message?.includes('connect') || e.message?.includes('unreachable')) {
            throw new Error('Anthropic is unreachable. Please check your internet connection.');
          }
          throw e;
        }
      }

      case 'google': {
        if (!config.apiKey) throw new Error('API key is required for Google Gemini');
        const modelName = config.model || 'gemini-1.5-pro';
        try {
          const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${config.apiKey}`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json'
              },
              body: JSON.stringify(payload)
            }
          );
          if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Google Gemini API request failed: Status ${response.status} - ${errText}`);
          }
          return response.json();
        } catch (e: any) {
          if (e.message?.includes('fetch failed') || e.code === 'ECONNREFUSED' || e.message?.includes('connect') || e.message?.includes('unreachable')) {
            throw new Error('Google Gemini is unreachable. Please check your internet connection.');
          }
          throw e;
        }
      }

      case 'ollama': {
        const host = config.apiKey || 'http://localhost:11434';
        try {
          const response = await fetch(`${host}/api/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              model: config.model || 'llama3',
              messages: payload.messages,
              tools: payload.tools,
              stream: false
            })
          });
          if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Ollama API request failed: Status ${response.status} - ${errText}`);
          }
          const data = await response.json() as any;
          return {
            choices: [{
              message: data.message
            }]
          };
        } catch (e: any) {
          if (e.message?.includes('fetch failed') || e.code === 'ECONNREFUSED' || e.message?.includes('refused') || e.message?.includes('connect')) {
            throw new Error(`Ollama is not running. Please start it on ${host.replace(/^https?:\/\//, '')}.`);
          }
          throw e;
        }
      }

      case 'custom': {
        if (!config.endpoint) throw new Error('Custom endpoint URL is required');
        let url = config.endpoint.trim();
        if (!url.endsWith('/chat/completions')) {
          if (url.endsWith('/')) {
            url = url.slice(0, -1);
          }
          url = `${url}/chat/completions`;
        }

        try {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json'
          };
          if (config.apiKey) {
            headers['Authorization'] = `Bearer ${config.apiKey}`;
          }
          const response = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload)
          });
          if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Custom API request failed: Status ${response.status} - ${errText}`);
          }
          return response.json();
        } catch (e: any) {
          if (e.message?.includes('fetch failed') || e.code === 'ECONNREFUSED' || e.message?.includes('connect') || e.message?.includes('unreachable')) {
            throw new Error(`Custom endpoint is unreachable. Please check the URL: ${config.endpoint}`);
          }
          throw e;
        }
      }

      default:
        throw new Error(`Unsupported AI provider: ${config.provider}`);
    }
  }

  async fetchModels(config: AIConfig): Promise<{ models: string[] }> {
    if (!config.endpoint) throw new Error('Custom endpoint URL is required');

    let url = config.endpoint.trim();
    if (url.endsWith('/chat/completions')) {
      url = url.replace(/\/chat\/completions$/, '');
    }
    if (!url.endsWith('/models')) {
      if (url.endsWith('/')) {
        url = url.slice(0, -1);
      }
      url = `${url}/models`;
    }

    try {
      const headers: Record<string, string> = {
        'Accept': 'application/json'
      };
      if (config.apiKey) {
        headers['Authorization'] = `Bearer ${config.apiKey}`;
      }

      const response = await fetch(url, { headers });
      if (!response.ok) {
        throw new Error(`Failed to fetch models: Status ${response.status}`);
      }

      const data = await response.json() as any;
      if (data && Array.isArray(data.data)) {
        const models = data.data.map((m: any) => m.id);
        return { models };
      }
      throw new Error('Invalid response structure received from /models endpoint');
    } catch (e: any) {
      if (e.message?.includes('fetch failed') || e.code === 'ECONNREFUSED' || e.message?.includes('connect') || e.message?.includes('unreachable')) {
        throw new Error(`Custom endpoint is unreachable. Please check the URL: ${config.endpoint}`);
      }
      throw e;
    }
  }
}
