# SiYuan plugin for DeepSeek Harness

[简体中文](README.zh-CN.md)

Search and read your SiYuan workspace in DeepSeek Harness. The plugin connects to SiYuan's built-in MCP server and returns source links that open the original blocks in SiYuan.

## Install

The initial version targets DeepSeek Harness `0.2.3-alpha.4`. Keep SiYuan running on the machine that hosts Harness, or use the HTTPS MCP URL of your own SiYuan instance.

- **DeepSeek Harness Desktop** — Open **Plugins - Add plugin** and enter `github:siyuan-note/siyuan-dsh-plugin`. Enable the plugin after installation.
- **DeepSeek Harness Web** — Run `dsh plugin --profile web add github:siyuan-note/siyuan-dsh-plugin`, then start or restart `dsh web`.

## Connect and use

1. Find the API token in SiYuan under **Settings - Authentication**. Set `SIYUAN_API_TOKEN` in the Harness host's environment before starting it. Alternatively, store the token under `refs.SIYUAN_API_TOKEN` in the Harness home `.credentials.yaml` using the [Harness credentials format](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.3-alpha.4/packages/credentials/credentials-local/README.md). A stored credential takes precedence over the environment variable.
2. The default MCP address is `http://127.0.0.1:6806/mcp` from the Harness host. To change it, add this entry to the active profile's `cordis.patch.yml`, replacing the example URL.

   ```yaml
   - id: siyuan-dsh-plugin
     config:
       url: https://notes.example.com/mcp
   ```

3. Run `/siyuan-status` in a Harness conversation to check the address, token and availability of the `search` and `block` MCP tools. Then try “Search SiYuan for my deployment notes and cite the original blocks.” Open a source link in your browser or use its `siyuan://blocks/…` URI in SiYuan Desktop.

The plugin exposes two read operations to the model. Note excerpts used in a response are sent to the model provider configured in Harness. The SiYuan API token stays on the Harness host and is sent only to the configured MCP endpoint.

## Development

Run `npm ci`, `npm test`, and `npm pack --dry-run`. The tests exercise authenticated MCP discovery, search and read calls against a local fixture. See [issue #22025](https://github.com/siyuan-note/siyuan/issues/22025) for project tracking.
