import { deniedTool, MODES } from './policy.js';

export const name = 'four-mode-boundary';
export const inject = ['tools'];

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
    ? { reason: `Tool ${exec.name} is outside the ${mode} preset. Open the appropriate mode instead.`, info: { name: 'PresetBoundaryError', code: 'preset-boundary' } }
    : undefined);
  ctx.on('tools/change', sync);
  sync();
}
