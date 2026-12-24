import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { A2UI_SKILLS, COMMON_TOOLS, MODES, ONTOLOGY_SKILLS, deniedTool, excludedSkills } from './policy-v2.js';

export const name = 'four-mode-validation';
export const inject = ['agents', 'agentPresets', 'tools', 'skills', 'agentDefaultModel', 'systemPrompt', 'subagents'];

export function apply(ctx, config) {
  ctx.effect(() => {
    const timer = setTimeout(() => {
      void validate(ctx, config).then(report => writeFile(config.reportPath, JSON.stringify(report, null, 2) + '\n', { mode: 0o600 }))
        .catch(error => writeFile(config.reportPath, JSON.stringify({ passed: false, error: error.stack ?? String(error) }, null, 2) + '\n', { mode: 0o600 }));
    }, 1500);
    timer.unref();
    return () => clearTimeout(timer);
  });
}

async function validate(ctx, config) {
  // Bash runtime variables are not necessarily process.env values in the Host.
  const require = createRequire(pathToFileURL(config.resolutionAnchor));
  const { scopeTarget } = await import(pathToFileURL(require.resolve('@deepseek-ai/dsh-scope')).href);
  const route = ctx.agentDefaultModel.currentSelection();
  const records = [];
  const retainedProbeIds = [];
  const fixtureNames = ['mcp__kuboard_probe__ping', 'mcp__business_probe__ping'];
  const fixtureDisposers = [];
  try {
    // Harmless synthetic tool definitions: no network connection or business writes.
    for (const name of fixtureNames) fixtureDisposers.push(ctx.tools.register({ name, description: 'Temporary preset boundary verification fixture.', parameters: { type: 'object', properties: {} }, output: { schema: { type: 'boolean' }, render: () => [] }, execute: async () => true }));
    for (const mode of MODES) {
      const handles = [];
      try {
        const sessionId = `preset-check-${mode}-${randomUUID()}`;
        const parent = await ctx.agents.create({ sessionId, meta: { cwd: config.cwd, agentPreset: mode }, agentOptions: route,
          setup: async agentCtx => { await ctx.agentPresets.mount(agentCtx, mode); } });
        handles.push(parent);
        retainedProbeIds.push(sessionId);
        const agent = parent.agent;
        const tools = ctx.tools.getAll(agent).map(tool => tool.name).sort();
        const decision = await ctx.waterfall(scopeTarget(agent, agent), 'agent/pre-step', { agent, messages: [], turn: 1, step: 1, signal: new AbortController().signal, modelSelection: route }, () => Promise.resolve({ kind: 'enter', messages: [] }));
        const catalog = decision.messages?.find(message => message.source?.kind === 'skill-catalog');
        const skills = (catalog?.source?.entries ?? []).map(skill => skill.name).sort();
        const prompt = await ctx.systemPrompt.assemble({ scope: agent, agent, session: agent.session, modelSelection: route });
        const checks = [
          ...COMMON_TOOLS.map(name => ({ check: `actual-common-tool:${name}`, passed: tools.includes(name) })),
          ...A2UI_SKILLS.map(name => ({ check: `actual-a2ui:${name}`, passed: skills.includes(name) })),
          { check: 'actual-pre-step-catalog-produced', passed: catalog !== undefined },
          { check: 'actual-catalog-excludes-forbidden', passed: !skills.some(name => excludedSkills(mode).includes(name)) },
          { check: 'all-seven-ontology-skills-only-in-ontology', passed: ONTOLOGY_SKILLS.every(name => skills.includes(name) === (mode === 'ontology')) },
          { check: 'ontology-cli-guidance-scoped', passed: prompt.sections.some(section => section.name === 'mode:ontology-cli' && section.text.includes('dontology.mjs')) === (mode === 'ontology') },
          ...fixtureNames.map(name => ({ check: `dynamic-mcp-mask:${name}`, passed: tools.includes(name) === !deniedTool(mode, name) })),
        ];
        if (mode === 'platform') {
          const report = await ctx.tools.get('preset_audit', agent).execute({}, {agent, signal: AbortSignal.timeout(30000)});
          checks.push({check:'preset_audit execution',passed:report.passed});
        }
        const loader = ctx.tools.get('skill', agent);
        // Exercise the real loader closure: globally present Office/admin skills
        // must fail SKILL_NOT_FOUND in modes that exclude them.
        for (const name of ['word', 'dsh-doc', 'k8s-static-publish']) {
          let loaded = false;
          let code;
          try {
            await loader.execute({ name }, { agent, signal: new AbortController().signal });
            loaded = true;
          } catch (error) { code = error.code; }
          checks.push({ check: `actual-skill-loader:${name}`, passed: loaded === !excludedSkills(mode).includes(name) && (loaded || code === 'SKILL_NOT_FOUND') });
        }
        // A fresh child joins the parent's exact standing revision, the same
        // primitive used by both default spawn and fork providers, without LLM work.
        const childId = `preset-check-child-${mode}-${randomUUID()}`;
        const child = await ctx.agents.create({ sessionId: childId, meta: { cwd: config.cwd, parentSession: agent.id, origin: 'subagent', agentPreset: mode }, agentOptions: route,
          setup: childCtx => { ctx.agentPresets.composeFrom(childCtx, agent.ctx); } });
        handles.push(child);
        retainedProbeIds.push(childId);
        const childTools = ctx.tools.getAll(child.agent).map(tool => tool.name).sort();
        checks.push({ check: 'child-inherits-preset', passed: ctx.agentPresets.composedPreset(child.agent.ctx) === mode });
        checks.push({ check: 'child-inherits-tool-boundaries', passed: !childTools.some(name => deniedTool(mode, name)) && COMMON_TOOLS.every(name => childTools.includes(name)) });
        const target = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
        const selected = ctx.tools.get('subagent', agent)?.parameters?.properties?.agent_preset?.enum ?? [];
        checks.push({ check: 'actual-cross-preset-schema', passed: MODES.every(id => selected.includes(id)) });
        const activation = await ctx.subagents.startActivation({
          provider: 'spawn', parent: agent, agentPreset: target,
          label: `Read-only cross-preset smoke ${mode} to ${target}`,
          prompt: [{ type: 'text', text: `This is a read-only preset smoke test. Do not call tools or create subagents. Reply exactly: PRESET_SMOKE_OK ${target}` }],
          signal: AbortSignal.timeout(120000), delivery: 'caller',
        });
        try {
          const liveChild = ctx.agents.get(activation.childId);
          const targetTools = liveChild ? ctx.tools.getAll(liveChild).map(tool => tool.name) : [];
          const childMode = liveChild && ctx.agentPresets.composedPreset(liveChild.ctx);
          const result = await activation.result;
          checks.push({ check: `actual-spawn:${mode}->${target}`, passed: result.stopReason === 'completed' && result.output.some(block => block.type === 'text' && block.text.includes(`PRESET_SMOKE_OK ${target}`)) });
          checks.push({ check: `actual-target-preset:${target}`, passed: liveChild !== undefined && childMode === target && liveChild.session.header.agentPreset === target });
          checks.push({ check: `actual-target-tools:${target}`, passed: COMMON_TOOLS.every(name => targetTools.includes(name)) && !targetTools.some(name => deniedTool(target, name)) });
          checks.push({ check: 'parent-remains-in-original-preset', passed: ctx.agentPresets.composedPreset(agent.ctx) === mode && !ctx.tools.getAll(agent).some(tool => deniedTool(mode, tool.name)) });
          retainedProbeIds.push(activation.childId);
        } finally { await activation.dispose(); }
        // Emulate the documented agent-own on-demand MCP exception. Its schema
        // can be local, but the monotonic preset guard must still refuse dispatch.
        for (const name of ['mcp__kuboard_own_probe__ping', 'mcp__business_own_probe__ping']) {
          const dispose = child.agent.ctx.tools.register({ name, description: 'Agent-own guard fixture.', parameters: { type: 'object', properties: {} }, output: { schema: { type: 'boolean' }, render: () => [] }, execute: async () => true });
          try {
            const denial = ctx.tools.checkGuards({ name, agent: child.agent, callId: 'preset-guard-check', rootCallId: 'preset-guard-check', token: Symbol('preset-guard-check'), arguments: {}, signal: new AbortController().signal });
            checks.push({ check: `agent-own-guard:${name}`, passed: Boolean(denial) === deniedTool(mode, name) });
          } finally { dispose(); }
        }
        records.push({ mode, tools, skills, checks });
      } finally { for (const handle of handles.reverse()) await handle.dispose(); }
    }
  } finally { for (const dispose of fixtureDisposers.reverse()) dispose(); }
  const roster = await ctx.agentPresets.remoteExportList();
  return { createdAt: new Date().toISOString(), passed: records.length === 4 && records.every(record => record.checks.every(check => check.passed)),
    method: 'Actual Agents, real pre-step catalog and loader, dynamic synthetic MCP registrations, child composeFrom and agent-own guards; four read-only cross-preset spawn activations on configured model; no real MCP connections.',
    defaultPreset: roster.presets.find(preset => preset.isDefault)?.id ?? null,
    retainedProbeIds, probeLifecycle: 'Disposed; blank persistence records retained as diagnostic evidence, never added to a workspace.', records };
}
