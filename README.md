# SiYuan plugin for DeepSeek Harness

[简体中文](README.zh-CN.md)

Search and read your SiYuan workspace in DeepSeek Harness. The plugin connects to SiYuan's built-in MCP server and returns source links that open the original blocks in SiYuan.

## Install

The plugin supports DeepSeek Harness `0.2.2-rc.5` and `0.2.3-alpha.4`. Keep SiYuan running on the machine that hosts Harness, or use the HTTPS MCP URL of your own SiYuan instance.

- **DeepSeek Harness Desktop** — Open **Plugins - Add plugin** and enter `github:siyuan-note/siyuan-dsh-plugin`. Enable the plugin after installation.
- **DeepSeek Harness Web** — Run `dsh plugin --profile web add github:siyuan-note/siyuan-dsh-plugin`, then start or restart `dsh web`.

## Connect and use

1. In Harness, open **Plugins - siyuan-dsh-plugin - SiYuan connection**. In SiYuan, find your API token under **Settings - Authentication**.
2. Enter your MCP URL and token. For SiYuan on the same machine as the Harness host, the default is `http://127.0.0.1:6806/mcp`.
3. Select **Test connection**, then **Save**. Harness keeps the token in its credential store. The token field stays blank when you reopen the page. Leave it blank to keep the current token, enter a replacement, or select **Remove token on save**. When changing the MCP URL, supply its token or remove the existing one.
4. Try “Search SiYuan for my deployment notes and cite the original blocks.” Open a source link in your browser or use its `siyuan://blocks/…` URI in SiYuan Desktop. `/siyuan-status` checks the saved connection from a conversation.

The plugin exposes two read operations to the model. Note excerpts used in a response are sent to the model provider configured in Harness. The SiYuan API token stays on the Harness host and is sent only to the configured MCP endpoint.

### Existing command-line configuration

The profile's `siyuan-dsh-plugin.config.url` and the `SIYUAN_API_TOKEN` credential reference continue to work until you save a new connection in the plugin. The reference can be supplied by the launch environment or the [Harness credentials file](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.3-alpha.4/packages/credentials/credentials-local/README.md).

Connection checks require the `search` and `block` tools to be exposed by SiYuan's MCP server.

## Development

Run `npm ci`, `npm test`, and `npm pack --dry-run`. The tests exercise authenticated MCP discovery, search and read calls against a local fixture. See [issue #22025](https://github.com/siyuan-note/siyuan/issues/22025) for project tracking.
