import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { createMcpToolDefinition } from "@deepseek-ai/dsh-mcp-client";
import { clientFor } from "./settings.js";
import { SiYuanError } from "./siyuan.js";

function qualifiedName(rawName) {
    const name = `mcp__siyuan_plugin__${rawName}`;
    const normalized = name.replace(/[^A-Za-z0-9_-]/g, "_");
    if (normalized === name && name.length <= 64) return name;
    const suffix = createHash("sha256").update(rawName).digest("hex").slice(0, 12);
    return `${normalized.slice(0, 51)}_${suffix}`;
}

export function createToolCatalog(ctx, settings) {
    const registered = new Map();
    let discovery;
    let activeConnection;
    let disposed = false;

    function remove(name, registration) {
        registration.lifetime.abort(new SiYuanError("This SiYuan MCP tool is no longer available."));
        registration.dispose();
        registered.delete(name);
    }

    function clear() {
        for (const [name, registration] of registered) remove(name, registration);
    }

    async function refresh() {
        if (disposed) return;
        discovery?.abort();
        const attempt = new AbortController();
        discovery = attempt;
        try {
            const connection = await settings.connection();
            if (attempt.signal.aborted) return;
            if (!isDeepStrictEqual(activeConnection, connection)) {
                clear();
                activeConnection = connection;
            }
            if (!connection.fullAccess || !connection.token) return;

            const client = clientFor(connection);
            const tools = await client.listTools(attempt.signal);
            if (attempt.signal.aborted) return;
            const exposed = new Map(tools.map((tool) => [tool.name, tool]));
            for (const [name, registration] of registered) {
                if (!isDeepStrictEqual(exposed.get(name), registration.tool)) remove(name, registration);
            }
            for (const tool of tools) {
                if (registered.has(tool.name)) continue;
                const lifetime = new AbortController();
                const definition = createMcpToolDefinition(ctx, {
                    name: qualifiedName(tool.name),
                    rawName: tool.name,
                    description: tool.description ?? tool.title ?? `SiYuan MCP tool ${tool.name}`,
                    inputSchema: tool.inputSchema,
                    outputSchema: tool.outputSchema,
                    taskRequired: tool.execution?.taskSupport === "required",
                    async call(args, execution) {
                        const signals = execution.signal ? [lifetime.signal, execution.signal] : [lifetime.signal];
                        const signal = AbortSignal.any(signals);
                        signal.throwIfAborted();
                        const current = await settings.connection();
                        if (!isDeepStrictEqual(connection, current)) {
                            throw new SiYuanError("The SiYuan connection has changed. Use the current MCP tool.");
                        }
                        return client.callTool(tool.name, args, signal);
                    },
                });
                registered.set(tool.name, { tool, lifetime, dispose: ctx.tools.register(definition) });
            }
        } catch (error) {
            if (!attempt.signal.aborted) {
                clear();
                if (!(error instanceof SiYuanError)) ctx.logger?.warn("Could not register the SiYuan MCP tools.");
            }
        } finally {
            if (discovery === attempt) discovery = undefined;
        }
    }

    return {
        refresh,
        dispose() {
            disposed = true;
            discovery?.abort();
            clear();
            activeConnection = undefined;
        },
    };
}
