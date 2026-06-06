import { describe, it, expect, beforeEach } from 'vitest'
import { useUIStore } from '../../../src/renderer/stores/useUIStore'

describe('useUIStore new states', () => {
  beforeEach(() => {
    // Reset to defaults
    const state = useUIStore.getState()
    state.setSidebarWidth(256)
    state.setAiPanelWidth(320)
    state.setAiProvider('Ollama')
    state.setAiModel('llama3:latest')
    state.setAiCustomEndpoint('')
    state.setAiCustomKey('')
  })

  it('manages panel widths correctly', () => {
    const store = useUIStore.getState()
    expect(store.sidebarWidth).toBe(256)
    expect(store.aiPanelWidth).toBe(320)

    store.setSidebarWidth(300)
    store.setAiPanelWidth(400)

    expect(useUIStore.getState().sidebarWidth).toBe(300)
    expect(useUIStore.getState().aiPanelWidth).toBe(400)
  })

  it('manages AI provider configurations correctly', () => {
    const store = useUIStore.getState()
    expect(store.aiProvider).toBe('Ollama')
    
    store.setAiProvider('Custom')
    store.setAiModel('my-custom-llm')
    store.setAiCustomEndpoint('http://localhost:8080/v1')
    store.setAiCustomKey('my-secret-key')

    const updated = useUIStore.getState()
    expect(updated.aiProvider).toBe('Custom')
    expect(updated.aiModel).toBe('my-custom-llm')
    expect(updated.aiCustomEndpoint).toBe('http://localhost:8080/v1')
    expect(updated.aiCustomKey).toBe('my-secret-key')
  })
})
