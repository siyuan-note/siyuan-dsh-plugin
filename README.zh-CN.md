# DeepSeek Harness 思源插件

[English](README.md)

在 DeepSeek Harness 中搜索和阅读思源工作空间。插件连接思源内置的 MCP 服务，并返回可打开原文的思源链接。

## 安装

首版面向 DeepSeek Harness `0.2.3-alpha.4`。在运行 Harness 的机器上打开思源，也可以使用自托管思源实例的 HTTPS MCP 地址。

- **DeepSeek Harness 桌面端** — 打开「插件 - 添加插件」，输入 `github:siyuan-note/siyuan-dsh-plugin`，安装后启用
- **DeepSeek Harness Web** — 运行 `dsh plugin --profile web add github:siyuan-note/siyuan-dsh-plugin`，然后启动或重启 `dsh web`

## 连接和使用

1. 在思源「设置 - 鉴权」中找到 API Token。在启动 Harness 前为宿主进程设置 `SIYUAN_API_TOKEN` 环境变量，也可以按 [Harness 凭据格式](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.3-alpha.4/packages/credentials/credentials-local/README.md) 将 Token 保存到 Harness 主目录下的 `.credentials.yaml`，键为 `refs.SIYUAN_API_TOKEN`。凭据文件中的值优先于环境变量。
2. 默认 MCP 地址是 Harness 宿主上的 `http://127.0.0.1:6806/mcp`。如需修改，将以下条目加入当前 profile 的 `cordis.patch.yml`，再换成实际地址。

   ```yaml
   - id: siyuan-dsh-plugin
     config:
       url: https://notes.example.com/mcp
   ```

3. 在 Harness 对话中运行 `/siyuan-status`，检查地址、Token，以及思源是否对外开放 `search` 和 `block` MCP 工具。然后可以试问「在思源里搜索我的部署记录，并引用原文」。点击来源链接可在浏览器中打开对应块，也可以在思源桌面端用 `siyuan://blocks/…` URI 打开。

插件为模型提供搜索和读取两个操作。回答使用的笔记内容会发给 Harness 配置的模型服务。思源 API Token 保存在 Harness 宿主，仅在请求所配置的 MCP 地址时发送。

## 开发

运行 `npm ci`、`npm test` 和 `npm pack --dry-run`。测试使用本地 MCP 服务验证鉴权、工具发现、搜索和读取。开发进度见 [issue #22025](https://github.com/siyuan-note/siyuan/issues/22025)。
