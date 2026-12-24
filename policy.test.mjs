import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MODES, A2UI_SKILLS, OFFICE_SKILLS, SCREENSHOT_SKILLS, ADMIN_SKILLS, KUBE_SKILLS, COMMON_TOOLS, excludedSkills, deniedTool } from './policy-v2.js';
import { apply } from './boundary-v2.js';

test('all modes retain common tools and all A2UI skills', () => {
  for (const mode of MODES) {
    for (const tool of COMMON_TOOLS) assert.equal(deniedTool(mode, tool), false, `${mode}: ${tool}`);
    for (const skill of A2UI_SKILLS) assert.equal(excludedSkills(mode).includes(skill), false);
  }
});
test('office, screenshot, administration and Kube boundaries follow approval', () => {
  for (const mode of MODES) {
    for (const skill of OFFICE_SKILLS) assert.equal(!excludedSkills(mode).includes(skill), ['office', 'ontology'].includes(mode));
    for (const skill of SCREENSHOT_SKILLS) assert.equal(!excludedSkills(mode).includes(skill), mode === 'office');
    for (const skill of ADMIN_SKILLS) assert.equal(!excludedSkills(mode).includes(skill), mode === 'platform');
    for (const skill of KUBE_SKILLS) assert.equal(!excludedSkills(mode).includes(skill), ['office', 'platform'].includes(mode));
    for (const tool of ['plugin_manager', 'cordis_inspect', 'codex_subscription_preferences', 'preset_audit']) assert.equal(!deniedTool(mode, tool), mode === 'platform');
    for (const tool of ['officecli', 'officecli-create']) assert.equal(!deniedTool(mode, tool), ['office', 'ontology'].includes(mode));
  }
});
test('six local Office-exclusive skills are allowed only in office mode', () => {
  for (const mode of MODES) {
    for (const skill of SCREENSHOT_SKILLS) assert.equal(!excludedSkills(mode).includes(skill), mode === 'office', `${mode}: ${skill}`);
  }
});
test('all present and future MCP names obey server class', () => {
  for (const mode of MODES) {
    for (const name of ['mcp__kuboard__query', 'mcp__kuboard_east__load_tools', 'mcp__east-kuboard__x']) assert.equal(!deniedTool(mode, name), mode === 'platform');
    for (const name of ['mcp__pencil__draw', 'mcp__new_server__load_tools']) assert.equal(!deniedTool(mode, name), ['office', 'ontology'].includes(mode));
  }
});
test('dynamic deny masks converge without recursive events; guards cover agent-own tools', () => {
  for (const mode of MODES) {
    const tools = new Map([['officecli', { name: 'officecli' }]]);
    const listeners = [];
    const masks = [];
    const guards = [];
    const ctx = { tools: {
      getAll: () => [...tools.values()],
      restrict: mask => { masks.push(mask); listeners.forEach(fn => fn()); },
      guard: fn => guards.push(fn),
    }, on: (_event, fn) => listeners.push(fn) };
    apply(ctx, { mode });
    tools.set('mcp__kuboard__new', { name: 'mcp__kuboard__new' });
    tools.set('mcp__business__new', { name: 'mcp__business__new' });
    listeners.forEach(fn => fn());
    const count = masks.length;
    listeners.forEach(fn => fn());
    assert.equal(masks.length, count);
    for (const name of tools.keys()) {
      assert.equal(masks.some(mask => mask.deny.includes(name)), deniedTool(mode, name));
      assert.equal(guards.some(fn => fn({ name })), deniedTool(mode, name));
    }
    assert.ok(masks.length <= 3);
  }
});
