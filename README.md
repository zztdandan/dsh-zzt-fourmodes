# dsh-zzt-fourmodes

为 DeepSeek Harness 提供普通、办公、本体、平台四种 preset。保留完整 A2UI、文件工具、Bash/Jobs、子代理、workflow、Goal 与调度能力，按职责分配专业工具和技能。

## 安装

在 DSH 的插件管理中使用 GitHub 源安装：

```text
github:zztdandan/dsh-zzt-fourmodes#main
```

当前版本 `1.3.1`，支持 DSH `>=0.2.3-alpha.3 <0.4.0-0`，已在 `0.3.0-rc.5` 验证。下限取 `0.2.3-alpha.3`：本包引用的 `dsh-tool-document` 及预设注册、工具限制、子代理和 A2UI 接口在该版本起已具备；上限不含 0.4，因为 0.4 移除了本包预设引用的 `dsh-tool-workflow`/`dsh-workflow-ptc`。项目无安装脚本、无构建步骤。更新时重新安装仓库最新提交；已经运行的会话可能保留旧 preset 修订，请新建会话验证。

从旧 `@local/dsh-four-modes` 迁移时，先安装本包并验证，再停用旧 bundle，避免重复维护两套 preset 声明。本包保留 `standard`、`office`、`ontology`、`platform` 的 preset ID 和现有审计工具名称。

## 模式分工

- `standard`：日常问答、研究、通用文件与可视化。
- `office`：Office、钉钉、非 Kuboard MCP 与静态站点发布。
- `ontology`：办公基础能力及已安装的 dontology 技能和 CLI。
- `platform`：DSH 插件、preset、模型渠道、技能/MCP 管理，以及 Kuboard、Kubernetes 运维。

职责外任务由 `subagent` 指定 `agent_preset` 自动委派，父代理核验并汇总。spawn 不继承对话，委派时须写清背景、绝对路径、授权范围与验收要求。fork 继承上下文；workflow 的 `agent()` 和 fork 均不支持跨 preset 选择。并发与深度沿用宿主配置。

工具边界使用 `ctx.tools.restrict` 和 `ctx.tools.guard`，技能边界使用 `excludedSkills`。这是能力分流，不是操作系统安全隔离；本包不自动连接 MCP、不安装专业工具，也不启用停用的连接器。

## 子智能体模型提示词

四模式使用完全相同的选择规则，按子任务自身难度选择：

| 任务 | 渠道 | 模型 | 思考档位 |
| --- | --- | --- | --- |
| 特别高难 | yundou / openai-codex（GPT 官方）/ sss | gpt-6.3-astra | low / medium |
| 高难子任务 | 同上 | gpt-6.1-sol | medium / high |
| 普通、调研、纯执行 | opencode-go / commandcode（CC） | DeepSeek V4.1 Flash | high |

默认 `subagent` 为 `opencode-go/deepseek-v4.1-flash`、思考 `high`。调用仍应显式填写 `provider`、`model`、`reasoning_effort`。同档渠道不可用时允许 Astra → Sol → Flash 逐档降级；Flash 两渠道均失败则报告。降档需说明原因、实际渠道及模型。

fork 仅在继承模型与思考档位符合任务规则时使用。workflow 显式选择渠道和模型，思考档位按当前接口尽量匹配。本包只提供提示词与默认值，不新增模型或思考档位执行校验，也不改变主智能体模型设置。

模型渠道及宿主“子智能体模型选择”选项需要使用者自行配置。本包不会创建账号、凭据或改写用户的模型白名单。渠道未配置时应报告不可用，不虚构成功。

## 可选能力与兼容性

本包按名称组合 DSH 内置插件和现有工具；A2UI、Office CLI、dontology 等外部能力需事先安装。缺失技能仍如实显示为缺失。

六项本机办公独占技能不随包分发；fourmodes 只按名称设置模式白名单和黑名单。若技能在本机安装，则办公模式允许加载，普通、本体、平台模式屏蔽。八项通用 Office 技能由宿主提供；本包继续保留另外四项 Office 补充技能及其许可证。

dontology CLI 默认从当前用户 DSH profile 的 `node_modules/dontology/bin/dontology.mjs` 定位，Node 使用宿主 `process.execPath`；自定义部署可通过 `DSH_ONTOLOGY_CLI` 指定 CLI 路径。没有 dontology 时不要使用本体技能执行任务。

平台模式保留只读 `preset_audit`。默认审计不落盘；验证插件默认停用，启用后会创建测试会话并进行模型调用，输出至系统临时目录。本包没有自动运行验证模型请求的安装脚本。

## 开发与检查

```sh
npm test
npm pack --dry-run
```

仓库中的 CI 执行策略测试、发布配置检查与包内容检查。发布包不包含本机 profile、账户、日志、备份或运行时报告。
