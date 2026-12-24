import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SCREENSHOT_SKILLS, excludedSkills } from './policy-v2.js';

const patch = readFileSync(new URL('./cordis.patch.yml', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

test('published preset references use the renamed package and portable paths', () => {
  assert.equal(manifest.name, 'dsh-zzt-fourmodes');
  assert.equal(manifest.scripts.prepare, undefined);
  assert.equal(manifest.scripts.postinstall, undefined);
  assert.equal(patch.includes('@local/dsh-four-modes'), false);
  assert.equal(/\/home\/|172\.16\./.test(patch), false);
  assert.equal((patch.match(/name: 'dsh-zzt-fourmodes\/boundary-v2'/g) ?? []).length, 4);
  assert.equal(patch.includes('nodeExecutable: !!js process.execPath'), true);
  assert.equal(patch.includes('- id: preset-chat\n  name:'), true);
});

test('all modes keep identical model tiers, fallback guidance and Flash defaults', () => {
  const rules = patch.split('\n').filter(line => line.includes('子智能体模型选择（四模式统一）：')).map(line => line.split('子智能体模型选择（四模式统一）：')[1]);
  assert.equal(rules.length, 4);
  assert.equal(new Set(rules).size, 1);
  for (const token of ['gpt-6.3-astra', 'low 或 medium', 'gpt-6.1-sol', 'medium 或 high', 'reasoning_effort 固定 high', 'Astra → Sol → Flash', '不因此停用 workflow']) assert.ok(rules[0].includes(token), token);
  assert.equal((patch.match(/reasoningEffort: high/g) ?? []).length, 4);
});

test('redistributed Office resources retain their licenses', () => {
  for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) assert.ok(readFileSync(new URL(file, import.meta.url), 'utf8').length > 100);
});

test('morph-ppt is fully absent while local-only skills remain policy names, not bundled payloads', () => {
  for (const file of ['package.json', 'cordis.patch.yml', 'README.md', 'THIRD_PARTY_NOTICES.md', 'policy.js', 'policy-v2.js', 'policy.json', 'policy.test.mjs']) {
    const text = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
    assert.equal(text.toLowerCase().includes('morph-ppt'), false, file);
  }
  for (const file of manifest.files) assert.equal(file.includes('morph-ppt'), false, file);
  assert.equal(existsSync(new URL('./office-legacy/skills/morph-ppt', import.meta.url)), false);
  for (const skill of SCREENSHOT_SKILLS) {
    assert.equal(existsSync(new URL(`./office-legacy/skills/${skill}`, import.meta.url)), false, skill);
    assert.equal(excludedSkills('office').includes(skill), false, skill);
    for (const mode of ['standard', 'ontology', 'platform']) assert.equal(excludedSkills(mode).includes(skill), true, `${mode}: ${skill}`);
  }
});
