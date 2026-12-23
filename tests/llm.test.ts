import { describe, expect, it } from 'vitest'
import { parseLlmReply } from '../src/services/llm'

describe('大模型输出校验', () => {
  it('解析普通 JSON', () => {
    const choice = parseLlmReply('{"pick": 2, "reasons": ["降水 60%，鞋选了防水的"]}', 8)
    expect(choice.index).toBe(2)
    expect(choice.reasons).toEqual(['降水 60%，鞋选了防水的'])
  })

  it('兼容代码块包裹与字符串序号', () => {
    const choice = parseLlmReply('```json\n{"pick": "3", "reasons": ["风大，外套防风"]}\n```', 8)
    expect(choice.index).toBe(3)
  })

  it('理由超过 3 条时截断', () => {
    const choice = parseLlmReply(
      '{"pick": 1, "reasons": ["a", "b", "c", "d"]}',
      8,
    )
    expect(choice.reasons).toHaveLength(3)
  })

  it('序号越界时拒绝', () => {
    expect(() => parseLlmReply('{"pick": 9, "reasons": ["x"]}', 8)).toThrow(/序号/)
  })

  it('没有理由时拒绝', () => {
    expect(() => parseLlmReply('{"pick": 1, "reasons": []}', 8)).toThrow(/理由/)
  })

  it('非 JSON 输出拒绝', () => {
    expect(() => parseLlmReply('我选第 2 套', 8)).toThrow(/JSON/)
  })
})
