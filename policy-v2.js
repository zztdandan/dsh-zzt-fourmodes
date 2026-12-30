export const MODES = ['standard', 'office', 'ontology', 'platform'];
export const PRESETS = Object.freeze({ standard: 'standard', office: 'zzt-office', ontology: 'zzt-ontology', platform: 'zzt-platform' });
export const A2UI_SKILLS = ['a2ui', 'a2ui-analytics', 'a2ui-devops', 'a2ui-forms'];
export const OFFICE_SKILLS = ['word', 'excel', 'pptx', 'word-form', 'pitch-deck', 'academic-paper', 'data-dashboard', 'financial-model'];
export const SCREENSHOT_SKILLS = ['drawio-skill', 'h5-arch-diagram', 'mineru-parse', 'officecli', 'skill-creator', 'torchv-openapi'];
export const ADMIN_SKILLS = ['dsh-doc', 'dsh-upgrade-plugin', 'inspector-trace', 'official-plugins', 'personalized-pages', 'session-retrospective', 'skillhub-cli-usage'];
export const KUBE_SKILLS = ['k8s-static-publish'];
export const ONTOLOGY_SKILLS = ['dontology', 'dontology-init', 'dontology-survey', 'dontology-skeleton', 'dontology-refine', 'dontology-prototype', 'dontology-consume'];
export const WORK_SKILLS = ['dws', 'img-gen', 'lucian-uxui', 'jev-decision'];
export const ADMIN_TOOLS = ['plugin_manager', 'cordis_inspect', 'codex_subscription_preferences', 'preset_audit'];
export const COMMON_TOOLS = ['read', 'write', 'edit', 'apply_patch', 'read_image', 'glob', 'grep', 'web_search', 'web_fetch', 'skill', 'ask_user_question', 'present', 'bash', 'job_list', 'job_output', 'job_kill', 'subagent', 'subagent_fork', 'list_agents', 'send_message', 'wait_agent', 'list_subagent_models', 'create_goal', 'get_goal', 'update_goal', 'schedule_create', 'schedule_list', 'schedule_view', 'schedule_edit'];

export function excludedSkills(mode) {
  if (!MODES.includes(mode)) throw new Error(`Unknown mode: ${mode}`);
  const excluded = [
    ...(mode !== 'office' ? SCREENSHOT_SKILLS : []),
    ...(!['office', 'ontology'].includes(mode) ? [...OFFICE_SKILLS, ...WORK_SKILLS] : []),
    ...(mode !== 'platform' ? ADMIN_SKILLS : []),
    ...(!['office', 'platform'].includes(mode) ? KUBE_SKILLS : []),
    ...(mode !== 'ontology' ? ONTOLOGY_SKILLS : []),
  ];
  return [...new Set(excluded)].sort();
}

export function mcpServer(name) {
  const match = /^mcp__(.+?)__/.exec(name);
  return match?.[1]?.toLowerCase();
}

export function isKuboard(server) {
  // Include numbered/region-qualified Kuboard instances, not just one literal id.
  return /kuboard/.test(server ?? '');
}

export function deniedTool(mode, name) {
  if (ADMIN_TOOLS.includes(name)) return mode !== 'platform';
  if (name === 'officecli' || name === 'officecli-create') return !['office', 'ontology'].includes(mode);
  const server = mcpServer(name);
  if (server !== undefined) {
    if (mode === 'standard') return true;
    if (mode === 'platform') return !isKuboard(server);
    return isKuboard(server);
  }
  // Reserve recognizable native dontology tool names for the ontology mode.
  if (/^dontology(?:_|$)/.test(name)) return mode !== 'ontology';
  return false;
}
