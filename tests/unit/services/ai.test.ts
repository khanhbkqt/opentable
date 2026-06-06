import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { AiClient } from '../../../src/main/services/ai'

describe('AiClient fetchModels', () => {
  let client: AiClient
  const originalFetch = global.fetch

  beforeEach(() => {
    client = new AiClient()
  })

  afterEach(() => {
    global.fetch = originalFetch
    vi.restoreAllMocks()
  })

  it('normalizes the endpoint URL correctly', async () => {
    const mockResponse = {
      data: [{ id: 'model-a' }, { id: 'model-b' }]
    }
    
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockResponse
    })
    global.fetch = fetchSpy

    const result = await client.fetchModels({
      provider: 'Custom',
      model: '',
      endpoint: 'http://localhost:11434/v1/chat/completions',
      apiKey: 'test-key'
    })

    expect(fetchSpy).toHaveBeenCalledWith('http://localhost:11434/v1/models', {
      headers: {
        'Accept': 'application/json',
        'Authorization': 'Bearer test-key'
      }
    })
    expect(result.models).toEqual(['model-a', 'model-b'])
  })

  it('handles endpoints without trailing slash correctly', async () => {
    const mockResponse = {
      data: [{ id: 'model-1' }]
    }
    
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockResponse
    })
    global.fetch = fetchSpy

    const result = await client.fetchModels({
      provider: 'Custom',
      model: '',
      endpoint: 'http://my-api-endpoint.com/v1',
      apiKey: ''
    })

    expect(fetchSpy).toHaveBeenCalledWith('http://my-api-endpoint.com/v1/models', {
      headers: {
        'Accept': 'application/json'
      }
    })
    expect(result.models).toEqual(['model-1'])
  })

  it('throws an error if response structure is invalid', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ invalid_key: [] })
    })
    global.fetch = fetchSpy

    await expect(
      client.fetchModels({
        provider: 'Custom',
        model: '',
        endpoint: 'http://localhost:11434/v1',
        apiKey: ''
      })
    ).rejects.toThrow('Invalid response structure received from /models endpoint')
  })

  it('throws an error if HTTP status is not ok', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => 'Unauthorized'
    })
    global.fetch = fetchSpy

    await expect(
      client.fetchModels({
        provider: 'Custom',
        model: '',
        endpoint: 'http://localhost:11434/v1',
        apiKey: ''
      })
    ).rejects.toThrow('Failed to fetch models: Status 401')
  })
})
