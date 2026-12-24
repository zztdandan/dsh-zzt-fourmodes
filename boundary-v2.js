import { deniedTool, MODES } from './policy-v2.js';
import { existsSync } from 'node:fs';

export const name = 'four-mode-boundary';
export const inject = ['tools', 'systemPrompt'];

/** A standing-preset restriction, inherited by spawned and forked Agents. */
export function apply(ctx, config) {
  const mode = config?.mode;
  if (!MODES.includes(mode)) throw new Error(`Invalid four-mode policy: ${mode}`);
  const denied = new Set();
  const sync = () => {
    // No scope means the shared Host-native registry, not this masked preset.
    const added = ctx.tools.getAll().map(tool => tool.name)
      .filter(tool => deniedTool(mode, tool) && !denied.has(tool));
    if (!added.length) return;
    // tools/change is synchronous: commit before restricting to avoid recursion.
    added.forEach(tool => denied.add(tool));
    ctx.tools.restrict({ deny: added });
  };
  // Guards also cover agent-local tools (e.g. MCP on-demand registrations),
  // which intentionally bypass inherited catalog restrictions.
  ctx.tools.guard(exec => deniedTool(mode, exec.name)
    ? { reason: `Tool ${exec.name} is outside the ${mode} preset. Delegate with subagent and the appropriate agent_preset.`, info: { name: 'PresetBoundaryError', code: 'preset-boundary' } }
    : undefined);
  ctx.on('tools/change', sync);
  sync();
  if (mode === 'ontology' && config.ontologyCli && existsSync(config.ontologyCli)) {
    ctx.systemPrompt.section({
      name: 'mode:ontology-cli',
      order: ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_SUFFIX'),
      interpolate: false,
      text: `本体 CLI 已安装。技能中的 dontology 命令请统一替换为 ${JSON.stringify(config.nodeExecutable)} ${JSON.stringify(config.ontologyCli)}，随后追加原有参数。通过 bash 工具在用户目标工作区执行，绝不在插件安装目录初始化业务项目。不要执行 npm 全局安装或 npm link。先加载相应 dontology 技能，再遵守其中变更、数据访问与确认规则。`,
    });
  }
}
