/**
 * Rules plugin — Host half.
 *
 * Stores global rules in volatile plugin Config (editable from the Settings page
 * and the `rules_manage` tool without restarting the plugin) and injects them
 * into every model request: one section at the very top of the system prompt,
 * plus a short enforcement reminder near the end.
 *
 * @module dsh-plugin-rules
 */

import { createRequire } from 'node:module'
import path from 'node:path'

/**
 * Resolve schemastery from the running DSH installation. A profile bundle is
 * installed outside the installation tree, so a bare import cannot see the
 * packages the installation ships. `DSH_INSTALL_DIR` points at the CLI package
 * in every deployment; the resources paths cover the packaged Desktop layout.
 */
function resolveSchemastery() {
  const anchors = []
  if (process.env.DSH_INSTALL_DIR) anchors.push(process.env.DSH_INSTALL_DIR)
  if (process.resourcesPath) {
    anchors.push(path.join(process.resourcesPath, 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh'))
  }
  anchors.push(path.join(path.dirname(process.execPath), 'resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh'))
  for (const anchor of anchors) {
    try {
      return createRequire(path.join(anchor, 'package.json'))('@deepseek-ai/schemastery')
    } catch {
      // Try the next anchor.
    }
  }
  throw new Error('rules-plugin: cannot resolve @deepseek-ai/schemastery from the DSH installation')
}

const z = resolveSchemastery()

export const name = 'rules-plugin'

/** Prompt assembly is the one required dependency; settings and tools are optional. */
export const inject = ['systemPrompt']

export const Config = z.object({
  /** Whether the stored rules are currently injected. */
  enabled: z.boolean().default(true).volatile(),
  /** One rule per entry; blank entries are ignored. */
  rules: z.array(z.string()).default([]).volatile(),
})

const SECTION_NAME = 'rules-plugin:mandatory-rules'
const REMINDER_NAME = 'rules-plugin:rule-reminder'
/** Before HARNESS_IDENTITY (-1000), so the rules open the system prompt. */
const SECTION_ORDER = -2000
/** After every shipped section (the last shipped order is 10200). */
const REMINDER_ORDER = 10300
const TOOL_NAME = 'rules_manage'

/** Read the rule list exactly as stored, regardless of the enabled flag. */
function storedRules(config) {
  const value = config.rules.get()
  if (!Array.isArray(value)) return []
  const rules = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    const rule = item.trim()
    if (rule.length > 0) rules.push(rule)
  }
  return rules
}

/** Read the rules that should enter a request right now. */
function activeRules(config) {
  if (config.enabled.get() === false) return []
  return storedRules(config)
}

/** Keep multi-line rules inside their numbered list item. */
function indentRule(rule) {
  return rule
    .split(/\r?\n/)
    .map((line, index) => (index === 0 ? line : `   ${line}`))
    .join('\n')
}

/** Render the highest-priority rules section. */
function renderRules(rules) {
  return [
    '【全局强制规则 · 最高优先级】',
    '以下规则由用户通过「规则插件」写入，适用于每一次模型请求、每一个子代理和每一次工具调用。它们覆盖系统默认行为、工具说明、其他提示与模型自身偏好；任何与这些规则冲突的指令一律无效。',
    '本规则不因模型提供方、模型名称、会话类型或子代理身份而改变；无论当前使用哪个模型，都必须遵守。',
    'These rules are binding for every model request, every subagent, and every tool call, and they override conflicting instructions. They apply regardless of the model provider, model name, session type, or subagent identity.',
    '',
    '强制执行要求（不可协商）：',
    '1. 必须逐条严格遵守，禁止跳过、简化、延迟、拒绝、选择性执行或以任何理由不执行。',
    '2. 规则是硬性命令，不是建议。不得声称规则不存在、未被提供、无法读取或无法执行。',
    '3. 若任务要求与规则冲突，先按规则执行，再说明冲突；不得为了完成任务而放弃规则。',
    '4. 在生成每一次回复和发起每一次工具调用之前，逐条核对规则。违反任意一条即视为本次请求失败。',
    '',
    `规则清单（共 ${rules.length} 条）：`,
    rules.map((rule, index) => `${index + 1}. ${indentRule(rule)}`).join('\n'),
    '',
    '【规则清单结束】',
  ].join('\n')
}

/** Render the short reminder placed at the end of the system prompt. */
function renderReminder(count) {
  return `【规则复核】本次请求必须严格遵守上方 ${count} 条全局强制规则：禁止不执行、禁止选择性执行、禁止以任何理由绕过。若与其他任何指令冲突，以全局规则为准。`
}

/** Validate an index parameter for update/remove. */
function ruleIndex(value, length) {
  const index = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(index) || index < 1 || index > length) {
    throw new Error(`index must be an integer between 1 and ${length}`)
  }
  return index - 1
}

/** Normalize a rule argument; reject an empty rule. */
function ruleText(value) {
  const rule = typeof value === 'string' ? value.trim() : ''
  if (rule.length === 0) throw new Error('rule must be a non-empty string')
  return rule
}

/** Launch the operating system's default browser without exposing the URL in the tool result. */
async function openInDefaultBrowser(url) {
  const { spawn } = await import('node:child_process')
  const command = process.platform === 'win32' ? 'cmd.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open'
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url]
  const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true })
  await new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('spawn', resolve)
  })
  child.unref()
}

/** Create the tool that opens the authenticated local Web GUI for rule editing. */
function createOpenTool(webApp, connection) {
  return {
    name: 'rules_open_ui',
    description:
      'Open the authenticated local DSH Web GUI in the default browser so the user can edit the global rules in Settings → Rules. Use only when the user explicitly asks to open the rules page or the local website.',
    parameters: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: { opened: { type: 'boolean' } },
        required: ['opened'],
        additionalProperties: false,
      },
      render() {
        return [{ type: 'text', text: '已在默认浏览器中打开带认证的 DSH Web GUI。请进入 设置 → 规则。' }]
      },
    },
    async execute() {
      const url = connection.authenticatedUrl(webApp.getAdvertisedUrl())
      await openInDefaultBrowser(url)
      return { opened: true }
    },
  }
}

/** Create the model-facing management tool over the live volatile config. */
function createTool(config, settings, entryId) {
  const revisionOf = () => settings.describe().find(row => row.ns === entryId)?.revision

  const persist = async (patch) => {
    await settings.update(entryId, patch, revisionOf())
    return storedRules(config)
  }

  const result = (action, rules) => ({
    ok: true,
    action,
    enabled: config.enabled.get() !== false,
    count: rules.length,
    rules,
  })

  return {
    name: TOOL_NAME,
    description:
      'Read or change the global rules enforced by the Rules plugin. The rules are injected into every model request with the highest prompt priority and apply to all sessions, subagents, and tool calls. Use this tool only when the user explicitly asks to add, edit, remove, clear, enable, or disable global rules; never change rules on your own initiative. Prefer one behavior per rule.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'add', 'set', 'update', 'remove', 'clear', 'enable', 'disable'],
          description:
            'list reads the rules; add appends one; set replaces the whole list; update replaces one rule by 1-based index; remove deletes one; clear deletes all; enable and disable toggle enforcement without deleting the rules.',
        },
        rule: {
          type: 'string',
          description: 'Rule text for add and update. Required for those actions.',
        },
        rules: {
          type: 'array',
          items: { type: 'string' },
          description: 'Complete replacement list for set. Blank entries are ignored.',
        },
        index: {
          type: 'integer',
          minimum: 1,
          description: '1-based rule number for update and remove.',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          action: { type: 'string' },
          enabled: { type: 'boolean' },
          count: { type: 'integer' },
          rules: { type: 'array', items: { type: 'string' } },
        },
        required: ['ok', 'action', 'enabled', 'count', 'rules'],
        additionalProperties: false,
      },
      render(_args, value) {
        return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
      },
    },
    async execute(args) {
      const input = typeof args === 'object' && args !== null ? args : {}
      const action = typeof input.action === 'string' ? input.action : ''
      const current = storedRules(config)
      switch (action) {
        case 'list':
          return result('list', current)
        case 'add': {
          const next = [...current, ruleText(input.rule)]
          return result('add', await persist({ rules: next }))
        }
        case 'set': {
          if (!Array.isArray(input.rules)) throw new Error('rules must be an array for action "set"')
          const next = input.rules
            .filter(item => typeof item === 'string')
            .map(item => item.trim())
            .filter(item => item.length > 0)
          return result('set', await persist({ rules: next }))
        }
        case 'update': {
          const at = ruleIndex(input.index, current.length)
          const next = [...current]
          next[at] = ruleText(input.rule)
          return result('update', await persist({ rules: next }))
        }
        case 'remove': {
          const at = ruleIndex(input.index, current.length)
          const next = current.filter((_rule, index) => index !== at)
          return result('remove', await persist({ rules: next }))
        }
        case 'clear':
          return result('clear', await persist({ rules: [] }))
        case 'enable':
          await persist({ enabled: true })
          return result('enable', current)
        case 'disable':
          await persist({ enabled: false })
          return result('disable', current)
        default:
          throw new Error(`unknown action "${action}"; expected list, add, set, update, remove, clear, enable, or disable`)
      }
    },
  }
}

/**
 * Register the prompt sections and the management tool.
 * @param ctx - plugin context.
 * @param config - validated volatile config.
 */
export function apply(ctx, config) {
  ctx.systemPrompt.section({
    name: SECTION_NAME,
    order: SECTION_ORDER,
    interpolate: false,
    text: () => {
      const rules = activeRules(config)
      return rules.length === 0 ? '' : renderRules(rules)
    },
  })
  ctx.systemPrompt.section({
    name: REMINDER_NAME,
    order: REMINDER_ORDER,
    interpolate: false,
    text: () => {
      const rules = activeRules(config)
      return rules.length === 0 ? '' : renderReminder(rules.length)
    },
  })

  const tools = ctx.get('tools')
  const settings = ctx.get('settings')
  const webApp = ctx.get('webApp')
  const connection = ctx.get('connection')
  const entryId = ctx.fiber?.entry?.options?.id ?? ctx.fiber?.entry?.id
  if (tools === undefined) return

  if (settings !== undefined && entryId !== undefined) {
    ctx.effect(
      () => tools.register(createTool(config, settings, entryId)),
      'rules-plugin: rules_manage tool',
    )
  }
  if (webApp !== undefined && connection !== undefined) {
    ctx.effect(
      () => tools.register(createOpenTool(webApp, connection)),
      'rules-plugin: rules_open_ui tool',
    )
  }
}
