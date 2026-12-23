import { describe, expect, it } from 'vitest'
import { LLM_PRESETS } from '../src/services/llm'

describe('大模型服务预设', () => {
  it('预设只包含公开地址与模型名，不含任何 Key 字段', () => {
    for (const preset of LLM_PRESETS) {
      expect(preset.baseUrl.startsWith('https://')).toBe(true)
      expect(preset.model.length).toBeGreaterThan(0)
      expect(Object.keys(preset)).not.toContain('apiKey')
      expect(JSON.stringify(preset)).not.toMatch(/sk-|Bearer /)
    }
  })

  it('包含 MiniMax 国内预设（官方 OpenAI 兼容地址与当前模型）', () => {
    const minimax = LLM_PRESETS.find((preset) => preset.id === 'minimax-cn')
    expect(minimax?.baseUrl).toBe('https://api.minimax.cn/v1')
    expect(minimax?.model).toBe('MiniMax-M3')
  })

  it('包含 MiniMax 国际预设与 DeepSeek', () => {
    expect(LLM_PRESETS.find((preset) => preset.id === 'minimax-intl')?.baseUrl).toBe(
      'https://api.minimax.io/v1',
    )
    expect(LLM_PRESETS.find((preset) => preset.id === 'deepseek')?.baseUrl).toBe(
      'https://api.deepseek.com',
    )
  })
})
