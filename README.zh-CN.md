# DeepSeek Harness 思源插件

[English](README.md)

通过思源内置的 MCP 服务，在 DeepSeek Harness 中使用思源工作空间。可以搜索和阅读笔记并打开原文，也可以启用全部已开放的 MCP 工具，新建文档、追加或编辑区块，以及执行工作空间提供的其他操作。

## 安装

插件支持 DeepSeek Harness `0.2.2-rc.5` 和 `0.2.3-alpha.4`。在运行 Harness 的机器上打开思源，也可以使用自托管思源实例的 HTTPS MCP 地址。

- **DeepSeek Harness 桌面端** — 打开「插件 - 添加插件」，输入 `github:siyuan-note/siyuan-dsh-plugin`，安装后启用
- **DeepSeek Harness Web** — 运行 `dsh plugin --profile web add github:siyuan-note/siyuan-dsh-plugin`，然后启动或重启 `dsh web`

## 连接和使用

1. 在 Harness 中打开「插件 - siyuan-dsh-plugin - 思源连接」。在思源的「设置 - 鉴权」中找到 API Token。
2. 填写 MCP 地址和 Token。思源和 Harness 宿主运行在同一台机器时，默认地址是 `http://127.0.0.1:6806/mcp`。
3. 点击「测试连接」，然后点击「保存」。Token 保存在 Harness 凭据库中，重新打开页面时输入框为空。留空可沿用当前 Token，也可以输入新值或勾选「保存时移除 Token」。更换 MCP 地址时，请提供新地址的 Token 或移除旧 Token。
4. 试问「在思源里搜索我的部署记录，并引用原文」。点击来源链接可在浏览器中打开对应块，也可以在思源桌面端用 `siyuan://blocks/…` URI 打开。对话中还可以用 `/siyuan-status` 检查已保存的连接。

### 启用完整 MCP 功能

在「思源连接」中勾选「启用思源开放的全部 MCP 工具」并保存。Harness 会发现思源在 MCP 对外提供设置中开放的工具，并以 `mcp__siyuan_plugin__` 为前缀注册。可以请 Harness 在指定笔记本中新建文档、向已有文档追加 Markdown，或修改指定区块。执行受 Harness 的工具权限设置约束。思源端调整开放范围后，工具列表会在约 30 秒内刷新，也可以重新保存连接触发刷新。

该选项默认关闭，从 v0.2.0 升级时也是如此。关闭后可继续使用原有搜索和读取工具。回答使用的笔记内容会发给 Harness 配置的模型服务。思源 API Token 保存在 Harness 宿主，仅在请求所配置的 MCP 地址时发送。

### 既有命令行配置

在插件界面保存新连接前，仍可使用 profile 中 `siyuan-dsh-plugin` 条目的 `config.url` 和 `SIYUAN_API_TOKEN` 凭据引用。可以通过启动环境或 [Harness 凭据文件](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.3-alpha.4/packages/credentials/credentials-local/README.md) 提供该凭据。

启用完整功能后，测试连接要求思源至少开放一个 MCP 工具。原有搜索和读取工具分别要求开放 `search` 和 `block`。

## 开发

运行 `npm ci`、`npm test` 和 `npm pack --dry-run`。测试使用本地 MCP 服务验证鉴权、工具发现、搜索、读取、写入转发和撤销工具。开发进度见 [issue #22025](https://github.com/siyuan-note/siyuan/issues/22025)。
