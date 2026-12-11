# SiYuan plugin for DeepSeek Harness

[简体中文](README.zh-CN.md)

Use your SiYuan workspace in DeepSeek Harness through SiYuan's built-in MCP server. Search and read notes with links to the original blocks, or enable all exposed MCP tools to create documents, append or edit blocks, and use the other operations offered by your workspace.

## Install

The plugin supports DeepSeek Harness `0.2.2-rc.5` and `0.2.3-alpha.4`. Keep SiYuan running on the machine that hosts Harness, or use the HTTPS MCP URL of your own SiYuan instance.

- **DeepSeek Harness Desktop** — Open **Plugins - Add plugin** and enter `github:siyuan-note/siyuan-dsh-plugin`. Enable the plugin after installation.
- **DeepSeek Harness Web** — Run `dsh plugin --profile web add github:siyuan-note/siyuan-dsh-plugin`, then start or restart `dsh web`.

## Connect and use

1. In Harness, open **Plugins - siyuan-dsh-plugin - SiYuan connection**. In SiYuan, find your API token under **Settings - Authentication**.
2. Enter your MCP URL and token. For SiYuan on the same machine as the Harness host, the default is `http://127.0.0.1:6806/mcp`.
3. Select **Test connection**, then **Save**. Harness keeps the token in its credential store. The token field stays blank when you reopen the page. Leave it blank to keep the current token, enter a replacement, or select **Remove token on save**. When changing the MCP URL, supply its token or remove the existing one.
4. Try “Search SiYuan for my deployment notes and cite the original blocks.” Open a source link in your browser or use its `siyuan://blocks/…` URI in SiYuan Desktop. `/siyuan-status` checks the saved connection from a conversation.

### Full MCP access

In **SiYuan connection**, select **Enable all exposed SiYuan MCP tools**, then **Save**. Harness discovers the tools enabled in SiYuan's MCP exposure settings and registers them under `mcp__siyuan_plugin__`. For example, ask Harness to create a document in a named notebook, append Markdown to an existing document, or update a specific block. Harness applies its tool permission settings. Changes to the exposed tools are reflected within about 30 seconds, or after saving the connection again.

The option starts off, including on upgrades from v0.2.0. Turning it off retains the search and read tools. Note content used in a response is sent to the model provider configured in Harness. The SiYuan API token stays on the Harness host and is sent only to the configured MCP endpoint.

### Existing command-line configuration

The profile's `siyuan-dsh-plugin.config.url` and the `SIYUAN_API_TOKEN` credential reference continue to work until you save a new connection in the plugin. The reference can be supplied by the launch environment or the [Harness credentials file](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.3-alpha.4/packages/credentials/credentials-local/README.md).

With full access enabled, the connection check requires at least one exposed MCP tool. The original search and read tools require `search` and `block`, respectively.

## Development

Run `npm ci`, `npm test`, and `npm pack --dry-run`. The tests cover authenticated discovery, search, reading, write forwarding, and withdrawal of tools against a local MCP fixture. See [issue #22025](https://github.com/siyuan-note/siyuan/issues/22025) for project tracking.
