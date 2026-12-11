import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import manifest from "../package.json" with { type: "json" };

export const defaultEndpoint = "http://127.0.0.1:6806/mcp";
const blockID = /^\d{14}-[a-z0-9]{7}$/;
const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
const maxReadLength = 40_000;

export class SiYuanError extends Error {
    constructor(message, code = "unavailable") {
        super(message);
        this.code = code;
    }
}

export function parseEndpoint(value) {
    let endpoint;
    try {
        endpoint = new URL(value);
    } catch {
        throw new SiYuanError("Enter a complete SiYuan MCP URL ending in /mcp.", "invalidURL");
    }
    const allowedProtocol = endpoint.protocol === "https:" ||
        (endpoint.protocol === "http:" && loopbackHosts.has(endpoint.hostname));
    if (!allowedProtocol || endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
        !endpoint.pathname.endsWith("/mcp")) {
        throw new SiYuanError("Use a SiYuan URL ending in /mcp with HTTPS or local loopback HTTP. Omit credentials, query and fragment.", "invalidURL");
    }
    return endpoint;
}

async function listExposedTools(client, options) {
    const tools = new Map();
    const seenCursors = new Set();
    let cursor;
    do {
        const page = await client.listTools(cursor ? { cursor } : undefined, options);
        for (const tool of page.tools) {
            if (tools.has(tool.name)) throw new SiYuanError("SiYuan listed a duplicate MCP tool.");
            tools.set(tool.name, tool);
        }
        cursor = page.nextCursor;
        if (cursor && seenCursors.has(cursor)) throw new SiYuanError("SiYuan repeated an MCP tools page.");
        if (cursor) seenCursors.add(cursor);
    } while (cursor);
    return [...tools.values()];
}

function textResult(result) {
    if (result.isError) {
        throw new SiYuanError("SiYuan could not read the requested content. Check that it exists and the notebook is accessible.");
    }
    const text = result.content.filter((item) => item.type === "text").map((item) => item.text).join("\n");
    if (!text) {
        throw new SiYuanError("SiYuan returned no text.");
    }
    return text;
}

export function createSiYuan({ url, resolveToken }) {
    async function request(operation, callerSignal, timeout = 15_000) {
        const endpoint = parseEndpoint(url);
        callerSignal?.throwIfAborted();
        let token;
        try {
            token = (await resolveToken())?.trim();
        } catch {
            throw new SiYuanError("Could not read the Harness credentials store.");
        }
        if (!token || !/^[!-~]+$/.test(token)) {
            throw new SiYuanError("Set a SiYuan API token in the plugin settings or set SIYUAN_API_TOKEN.", "missingToken");
        }

        const deadline = AbortSignal.timeout(timeout);
        const signal = callerSignal ? AbortSignal.any([deadline, callerSignal]) : deadline;
        let denied = false;
        const transport = new StreamableHTTPClientTransport(endpoint, {
            requestInit: { headers: { Authorization: `Token ${token}` } },
            // 将重定向处理交给 fetch，固定拒绝跳转。
            redirectPolicy: "follow",
            async fetch(input, init) {
                const limit = init?.method === "DELETE" ? AbortSignal.timeout(2_000) : signal;
                const requestSignal = init?.signal ? AbortSignal.any([limit, init.signal]) : limit;
                const response = await fetch(input, { ...init, signal: requestSignal, redirect: "error" });
                denied ||= response.status === 401 || response.status === 403;
                return response;
            },
        });
        const client = new Client({ name: manifest.name, version: manifest.version }, {
            versionNegotiation: { mode: "auto" },
        });
        try {
            await client.connect(transport, { signal });
            return await operation(client, endpoint, { signal });
        } catch (error) {
            callerSignal?.throwIfAborted();
            if (error instanceof SiYuanError) throw error;
            if (denied) throw new SiYuanError("SiYuan denied access. Check the API Token and workspace access.", "denied");
            if (deadline.aborted) throw new SiYuanError("The SiYuan MCP request timed out.", "timeout");
            throw new SiYuanError("Could not communicate with SiYuan. Check that SiYuan is running and the MCP URL is reachable without a redirect.", "unreachable");
        } finally {
            try {
                if (transport.sessionId) await transport.terminateSession();
            } catch {
                // 旧版服务可能不支持主动关闭 MCP 会话。
            } finally {
                await client.close();
            }
        }
    }

    return {
        status(signal, fullAccess = false) {
            return request(async (client, endpoint, options) => {
                const tools = await listExposedTools(client, options);
                const names = new Set(tools.map((tool) => tool.name));
                if (fullAccess && names.size === 0) {
                    throw new SiYuanError("Connected to the MCP endpoint. Expose at least one MCP tool in SiYuan.", "noExposedTools");
                }
                if (!fullAccess && (!names.has("search") || !names.has("block"))) {
                    throw new SiYuanError("Connected to the MCP endpoint. Enable the search and block tools in SiYuan's MCP exposure settings.", "missingTools");
                }
                const version = client.getServerVersion()?.version;
                const availability = fullAccess ? `${tools.length} MCP tools exposed.` : "Search and block tools are available.";
                return `SiYuan${version ? ` ${version}` : ""} connected at ${endpoint.href}. ${availability}`;
            }, signal);
        },
        listTools(signal) {
            return request((client, _endpoint, options) => listExposedTools(client, options), signal);
        },
        callTool(name, args, signal) {
            let dispatched = false;
            return request((client, _endpoint, options) => {
                dispatched = true;
                return client.callTool({ name, arguments: args }, options);
            }, signal, 120_000).catch((error) => {
                if (dispatched && !signal?.aborted && error instanceof SiYuanError && ["timeout", "unreachable"].includes(error.code)) {
                    throw new SiYuanError("The SiYuan MCP result could not be confirmed. Check the workspace before retrying a write.", error.code);
                }
                throw error;
            });
        },
        search({ query, page = 1 }, signal) {
            const keyword = query.trim();
            if (!keyword || keyword.length > 500 || !Number.isInteger(page) || page < 1 || page > 100) {
                throw new SiYuanError("Enter up to 500 characters of search text and a page from 1 to 100.");
            }
            return request(async (client, _endpoint, options) => {
                const result = await client.callTool({
                    name: "search",
                    arguments: { action: "fulltext", query: keyword, method: 0, page, pageSize: 10 },
                }, options);
                return textResult(result);
            }, signal);
        },
        read({ id }, signal) {
            if (!blockID.test(id)) throw new SiYuanError("Enter a valid SiYuan block or document ID.");
            return request(async (client, endpoint, options) => {
                const result = await client.callTool({
                    name: "block",
                    arguments: { action: "get_kramdown", id },
                }, options);
                const text = textResult(result);
                const body = text.length > maxReadLength ?
                    `${text.slice(0, maxReadLength).toWellFormed()}\n\n[Content truncated]` : text;
                const browserURL = new URL(endpoint);
                browserURL.pathname = endpoint.pathname.slice(0, -3);
                browserURL.searchParams.set("id", id);
                return `Source: [Open in SiYuan](${browserURL.href})\nDesktop URI: siyuan://blocks/${id}\n\n${body}`;
            }, signal);
        },
    };
}
