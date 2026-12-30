# dsh-zzt-fourmodes 2.1.1

面向 DSH 0.4.0-rc.1。先安装 dontology 0.4.6，再通过插件管理安装本目录 npm pack 生成的本地包。新建会话选择下列模式。仅覆盖 standard，新增三个专业模式。Chat、PTC、Minimal、Cordis 以及默认选择不变。不改写旧会话，原 zzt-general 入口不再注册。停用本包恢复原生 Standard；dontology 是单独管理的全局插件。

## 模式分工

- `standard`：日常问答、研究、通用文件与可视化。
- `zzt-office`：Office、钉钉、非 Kuboard MCP 与静态站点发布。
- `zzt-ontology`：办公基础能力及已安装的 dontology 技能和 CLI。
- `zzt-platform`：DSH 插件、preset、模型渠道、技能/MCP 管理，以及 Kuboard、Kubernetes 运维。

职责外任务由 `subagent` 指定 `agent_preset` 自动委派，父代理核验并汇总。spawn 不继承对话，委派时须写清背景、绝对路径、授权范围与验收要求。fork 继承上下文，不切换 preset。并发与深度沿用宿主配置。

工具边界使用 `ctx.tools.restrict` 和 `ctx.tools.guard`，技能边界使用 `excludedSkills`。这是能力分流，不是操作系统安全隔离；本包不自动连接 MCP、不安装专业工具，也不启用停用的连接器。

## 子智能体模型提示词

四模式使用完全相同的选择规则，按子任务自身难度选择：

| 任务 | 渠道 | 模型 | 思考档位 |
| --- | --- | --- | --- |
| 特别高难 | yundou / openai-codex（GPT 官方）/ sss | gpt-6.3-astra | low / medium |
| 高难子任务 | 同上 | gpt-6.2-sol | medium / high |
| 普通、调研、纯执行 | opencode-go / commandcode（CC） | DeepSeek V4.1 Flash | high |

默认 `subagent` 为 `opencode-go/deepseek-v4.1-flash`、思考 `high`。调用仍应显式填写 `provider`、`model`、`reasoning_effort`。同档渠道不可用时允许 Astra → Sol → Flash 逐档降级；Flash 两渠道均失败则报告。降档需说明原因、实际渠道及模型。

fork 仅在继承模型与思考档位符合任务规则时使用。本包只提供提示词与默认值，不新增模型或思考档位执行校验，也不改变主智能体模型设置。

模型渠道及宿主“子智能体模型选择”选项需要使用者自行配置。本包不会创建账号、凭据或改写用户的模型白名单。渠道未配置时应报告不可用，不虚构成功。

## 可选能力与兼容性

本包按名称组合 DSH 内置插件和现有工具；A2UI、Office CLI、dontology 等外部能力需事先安装。缺失技能仍如实显示为缺失。

六项本机办公独占技能不随包分发；fourmodes 只按名称设置模式白名单和黑名单。若技能在本机安装，则办公模式允许加载，普通、本体、平台模式屏蔽。八项通用 Office 技能由宿主提供；本包继续保留另外四项 Office 补充技能及其许可证。

dontology CLI 默认从当前用户 DSH profile 的 `node_modules/dontology/bin/dontology.mjs` 定位，Node 使用宿主 `process.execPath`；自定义部署可通过 `DSH_ONTOLOGY_CLI` 指定 CLI 路径。没有 dontology 时不要使用本体技能执行任务。

平台模式提供只读 `preset_audit`，列出工具、技能和委派范围。外部工具缺失会出现在检查结果中。仅四个新模式彼此开放原生 spawn 委派。配置默认模型不替代宿主渠道授权。

## 开发与检查

共享插件在 `config/plugins.yml.in`，职责和委派在 `personas/`，模型分级只编辑 `personas/model-selection.md`。修改后运行 `npm run build` 生成安装补丁，再运行 `npm test` 和 `npm pack --dry-run`。发布包不包含本机账户、配置或业务数据。
