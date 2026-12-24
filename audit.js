import { writeFile, rename } from 'node:fs/promises';
import { MODES, A2UI_SKILLS, COMMON_TOOLS, OFFICE_SKILLS, SCREENSHOT_SKILLS, ADMIN_SKILLS, KUBE_SKILLS, ONTOLOGY_SKILLS, deniedTool, excludedSkills } from './policy-v2.js';

export const name = 'four-mode-audit';
export const inject = ['tools', 'skills', 'agentPresets', 'systemPrompt', 'workingDirectory'];

export async function audit(ctx, cwd) {
  const roster = await ctx.agentPresets.list();
  const modes = [];
  for (const mode of MODES) {
    const lease = await ctx.agentPresets.acquireScope(mode);
    try {
      const scope = lease.key;
      const tools = ctx.tools.getAll(scope).map(t => t.name).sort();
      const raw = await ctx.skills.snapshot({ scope, cwd });
      const exclude = new Set(excludedSkills(mode));
      const skills = raw.skills.filter(s => s.invocation.modelInvocable && !exclude.has(s.name)).map(s => s.name).sort();
      const prompt = await ctx.systemPrompt.assemble({ scope });
      const delegation = ctx.tools.get('subagent', scope);
      const presetChoices = delegation?.parameters?.properties?.agent_preset?.enum ?? [];
      const fork = ctx.tools.get('subagent_fork', scope);
      const checks = [
        { check: 'cross-preset-choices', passed: presetChoices.length === MODES.length && MODES.every(id => presetChoices.includes(id)) },
        { check: 'fork-keeps-parent-preset', passed: !fork?.parameters?.properties?.agent_preset },
        { check: 'cross-preset-routing-guidance', passed: prompt.sections.some(section => section.text?.includes('跨模式委派：')) },
        // Web tools are Agent-route dependent; a cold preset lease has no model route.
        ...COMMON_TOOLS.filter(name => !['web_search', 'web_fetch'].includes(name)).map(name => ({ check: `common-tool:${name}`, passed: tools.includes(name) })),
        ...A2UI_SKILLS.map(name => ({ check: `a2ui-skill:${name}`, passed: skills.includes(name) })),
        { check: 'discovery-complete', passed: raw.complete },
        { check: 'no-forbidden-tool', passed: !tools.some(name => deniedTool(mode, name)) },
        { check: 'office-tools-boundary', passed: ['office', 'ontology'].includes(mode) === tools.includes('officecli') && ['office', 'ontology'].includes(mode) === tools.includes('officecli-create') },
        { check: 'admin-tools-boundary', passed: (mode === 'platform') === tools.includes('plugin_manager') && (mode === 'platform') === tools.includes('cordis_inspect') },
        { check: 'office-skills-boundary', passed: OFFICE_SKILLS.filter(name => raw.skills.some(skill => skill.name === name)).every(name => ['office', 'ontology'].includes(mode) === skills.includes(name)) },
        { check: 'admin-skills-boundary', passed: ADMIN_SKILLS.every(name => (mode === 'platform') === skills.includes(name)) },
        { check: 'kube-skills-boundary', passed: KUBE_SKILLS.every(name => ['office', 'platform'].includes(mode) === skills.includes(name)) },
        { check: 'office-exclusive-local-skills-boundary', passed: SCREENSHOT_SKILLS.filter(name => raw.skills.some(skill => skill.name === name)).every(name => mode === 'office' ? skills.includes(name) : !skills.includes(name)) },
        { check: 'ontology-only-ontology', passed: mode === 'ontology' || ONTOLOGY_SKILLS.every(name => !skills.includes(name)) },
      ];
      modes.push({ id: mode, name: roster.find(p => p.id === mode)?.name, tools, skills, checks, presetChoices,
        skillCatalogBasis: 'Cold provider snapshot filtered using declared mode exclusions; actual Agent catalog is tested separately.',
        dynamicWebTools: 'Require actual Agent/model route; not asserted from a cold preset lease.',
        promptSections: prompt.sections.filter(s => s.text).map(s => ({ name: s.name, characters: s.text.length })),
        missingScreenshotSkills: mode === 'office' ? SCREENSHOT_SKILLS.filter(name => !raw.skills.some(skill => skill.name === name)) : [],
        ontologyPackagePresent: mode === 'ontology' ? skills.includes('dontology') : undefined });
    } finally { await lease[Symbol.asyncDispose](); }
  }
  // Remote/tool values must be lossless JSON (optional fields cannot be undefined).
  return JSON.parse(JSON.stringify({ createdAt: new Date().toISOString(), cwd, passed: modes.every(mode => mode.checks.every(c => c.passed)), roster, modes }));
}

export function apply(ctx, config) {
  const run = (_args, exec) => audit(ctx, exec?.agent ? ctx.workingDirectory.get(exec.agent.session) : config.cwd);
  ctx.tools.register({
    name: 'preset_audit',
    description: 'Read-only audit of the four installed presets: actual scoped tools, effective skill catalogs and boundary checks. No model calls or business writes.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: { schema: { type: 'object' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }] },
    execute: run,
  });
  if (config.reportPath) {
    ctx.effect(() => {
      const timer = setTimeout(() => {
        void run().then(async report => {
          const temp = `${config.reportPath}.tmp`;
          await writeFile(temp, `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
          await rename(temp, config.reportPath);
        }).catch(error => ctx.logger.error(`Four-mode audit failed: ${error.stack ?? error}`));
      }, 1500);
      timer.unref();
      return () => clearTimeout(timer);
    });
  }
}
