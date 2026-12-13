// 构建期把 algo/ops/*.yml 作为原始文本打进 bundle，运行时用 yaml 解析成结构化规则。
// 新增算子/规则只需在 ops/ 目录下加一个 yml 文件（文件名 = 算子 id），无需改任何代码。
import { parse } from 'yaml'
import type { Rule } from './rules'

const rawModules = import.meta.glob('../../ops/*.yml', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

function loadRules(): Record<string, Rule[]> {
  const rules: Record<string, Rule[]> = {} // opId -> [{ rule, algo, engine, executor, stages, note }]
  for (const [path, text] of Object.entries(rawModules)) {
    const fileName = path.split('/').pop()!.replace(/\.yml$/, '')
    let doc: Record<string, unknown>
    try {
      doc = parse(text) as Record<string, unknown>
    } catch (e) {
      // 单个 yml 解析失败不拖垮整页，控制台报错并跳过该文件
      console.error(`[selector] 解析 ${fileName}.yml 失败：`, e)
      continue
    }
    for (const [op, list] of Object.entries(doc || {})) {
      if (Array.isArray(list)) rules[op] = list as Rule[]
    }
  }
  return rules
}

export const RULES = loadRules()
export const OPS: string[] = Object.keys(RULES)