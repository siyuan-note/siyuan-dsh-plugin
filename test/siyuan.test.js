import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { apply, Config } from "../src/index.js";
import { createConnectionSettings } from "../src/settings.js";
import { registerSettingsRoute } from "../src/settings-route.js";
import { createSiYuan, defaultEndpoint } from "../src/siyuan.js";
import { createToolCatalog } from "../src/tool-catalog.js";

const blockID = "20261210123456-abc1234";
const testToken = "fixture-token";

function credentials(resolve) {
    let record;
    return {
        async resolve(ref) {
            assert.equal(ref, "SIYUAN_API_TOKEN");
            return { value: resolve() };
        },
        readRecord: async () => record,
        async modifyRecord(_key, mutate) {
            record = (await mutate(record)) ?? record;
            return record;
        },
    };
}

async function serve(t, options = {}) {
    const calls = [];
    const server = createServer(async (req, res) => {
        if (req.method !== "POST" || req.url !== "/mcp") {
            res.writeHead(405).end();
            return;
        }
        if (req.headers.authorization !== `Token ${testToken}`) {
            res.writeHead(401).end("Access denied for test token");
            return;
        }
        let bytes = "";
        for await (const chunk of req) bytes += chunk;
        const message = JSON.parse(bytes);
        if (message.id === undefined) {
            res.writeHead(202).end();
            return;
        }

        const reply = { jsonrpc: "2.0", id: message.id };
        switch (message.method) {
            case "initialize":
                reply.result = {
                    protocolVersion: "2025-11-25",
                    capabilities: { tools: {} },
                    serverInfo: { name: "SiYuan", version: "3.9.0" },
                };
                break;
            case "tools/list":
                reply.result = options.page?.(message.params?.cursor) ?? {
                    tools: (options.tools ?? ["search", "block"]).map((name) => ({
                        name, inputSchema: { type: "object" },
                    })),
                };
                break;
            case "tools/call":
                calls.push(message.params);
                reply.result = options.call?.(message.params) ?? {
                    content: [{ type: "text", text: message.params.name === "search" ? `  id: ${blockID}` : "# A fixture note" }],
                };
                break;
            default:
                reply.error = { code: -32601, message: "Method not found" };
        }
        res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(reply));
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    return { url: `http://127.0.0.1:${server.address().port}/mcp`, calls };
}

test("registers the read tools and checks the MCP connection through the slash command", async (t) => {
    const { url, calls } = await serve(t);
    const tools = new Map();
    let command;
    let token = testToken;
    apply({
        credentials: credentials(() => token),
        tools: { register: (tool) => tools.set(tool.name, tool) },
        effect: (factory) => t.after(factory()),
        inject: ([service], register) => {
            if (service === "commands") register({ commands: { register: (value) => { command = value; } } });
        },
    }, Config({ url }));

    assert.equal(Config({}).url, defaultEndpoint);
    assert.deepEqual([...tools.keys()], ["siyuan_search", "siyuan_read"]);
    assert.equal(command.name, "siyuan-status");
    assert.match((await command.handler({})).text, /SiYuan 3\.9\.0 connected/);
    assert.match(await tools.get("siyuan_search").execute({ query: " fixture " }, {}), new RegExp(blockID));
    const body = await tools.get("siyuan_read").execute({ id: blockID }, {});
    assert.ok(body.includes(`${new URL("/", url)}?id=${blockID}`));
    assert.ok(body.includes(`siyuan://blocks/${blockID}`));
    assert.ok(body.includes("# A fixture note"));
    assert.deepEqual(calls, [
        { name: "search", arguments: { action: "fulltext", query: "fixture", method: 0, page: 1, pageSize: 10 } },
        { name: "block", arguments: { action: "get_kramdown", id: blockID } },
    ]);

    token = "rejected-token";
    const status = await command.handler({});
    assert.equal(status.kind, "error");
    assert.match(status.text, /denied access/);
    assert.ok(!status.text.includes(token));
});

test("reports missing SiYuan tools and rejects invalid input before a request", async (t) => {
    const { url, calls } = await serve(t, { tools: ["search"] });
    const siyuan = createSiYuan({ url, resolveToken: async () => testToken });
    await assert.rejects(siyuan.status(), /Enable the search and block tools/);
    assert.throws(() => siyuan.search({ query: "", page: 1 }), /search text/);
    assert.throws(() => siyuan.read({ id: "invalid" }), /block or document ID/);
    assert.deepEqual(calls, []);
});

test("never follows redirects with the SiYuan token", async (t) => {
    let forwarded = false;
    const server = createServer((req, res) => {
        if (req.url === "/mcp") res.writeHead(307, { Location: "/other" }).end();
        else {
            forwarded = true;
            res.writeHead(500).end();
        }
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    const url = `http://127.0.0.1:${server.address().port}/mcp`;
    const siyuan = createSiYuan({ url, resolveToken: async () => testToken });
    await assert.rejects(siyuan.status(), /reachable without a redirect/);
    assert.equal(forwarded, false);
});

test("tests a draft without saving it and keeps a saved token bound to its URL", async (t) => {
    const { url } = await serve(t);
    const store = credentials(() => testToken);
    const settings = createConnectionSettings(store, url);
    const initial = { url, tokenConfigured: true, fullAccess: false };
    assert.deepEqual(await settings.read(), initial);
    assert.deepEqual(await settings.save({ url, token: "", removeToken: false }), initial);
    assert.equal(await store.readRecord(), undefined);

    const next = await serve(t);
    const draft = { url: next.url, token: "", removeToken: false };
    await assert.rejects(settings.test(draft), /token for the new MCP URL/);
    await assert.rejects(settings.save(draft), /token for the new MCP URL/);
    assert.deepEqual(await settings.read(), initial);

    draft.token = testToken;
    assert.match(await settings.test(draft), /connected/);
    assert.deepEqual(await settings.read(), initial);
    assert.deepEqual(await settings.save(draft), { url: next.url, tokenConfigured: true, fullAccess: false });
    assert.match(await (await settings.client()).status(), new RegExp(new URL(next.url).port));
    assert.deepEqual(await settings.save({ ...draft, removeToken: true }), { url: next.url, tokenConfigured: false, fullAccess: false });
    await assert.rejects((await settings.client()).status(), /SIYUAN_API_TOKEN/);
});

test("settings RPC returns no saved token and does not expose storage errors", async () => {
    const store = credentials(() => testToken);
    const settings = createConnectionSettings(store, defaultEndpoint);
    let route;
    let saved = 0;
    registerSettingsRoute({ fetch: { register: (value) => { route = value; } } }, settings, () => { saved++; });
    async function call(action, draft) {
        const response = await route.fetch(new Request(`http://localhost${route.path}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "client-request", method: "siyuan-dsh-plugin/settings", rpcId: "1", payload: { action, draft } }),
        }));
        return (await response.json()).result;
    }

    assert.deepEqual(await call("read"), { ok: true, value: { url: defaultEndpoint, tokenConfigured: true, fullAccess: false } });
    assert.equal((await call("save", { url: defaultEndpoint })).ok, false);
    const draft = { url: defaultEndpoint, token: "a-new-token", removeToken: false };
    assert.equal((await call("save", { ...draft, fullAccess: "true" })).ok, false);
    assert.deepEqual(await call("save", draft), { ok: true, value: { url: defaultEndpoint, tokenConfigured: true, fullAccess: false } });
    assert.equal((await call("save", { ...draft, fullAccess: true })).value.fullAccess, true);
    store.modifyRecord = async () => { throw new Error(`Failed to store ${draft.token}`); };
    const failed = await call("save", draft);
    assert.equal(failed.ok, false);
    assert.ok(!JSON.stringify(failed).includes(draft.token));
    assert.equal(saved, 2);
});

test("publishes paginated MCP schemas and forwards writes only while the connection is enabled", async (t) => {
    const inputSchema = {
        type: "object",
        properties: { action: { type: "string", enum: ["append"] }, data: { type: "string" } },
        required: ["action", "data"],
    };
    const block = { name: "block", description: "Append blocks", inputSchema };
    let exposed = true;
    const { url, calls } = await serve(t, {
        page: (cursor) => cursor === "next"
            ? { tools: exposed ? [block] : [] }
            : { tools: [{ name: "search", inputSchema: { type: "object" } }], nextCursor: "next" },
        call: ({ arguments: args }) => ({
            content: [{ type: "text", text: args.data }],
            structuredContent: { id: blockID },
        }),
    });
    const store = credentials(() => testToken);
    const settings = createConnectionSettings(store, url);
    const tools = new Map();
    const catalog = createToolCatalog({
        tools: {
            register(tool) {
                assert.ok(!tools.has(tool.name));
                tools.set(tool.name, tool);
                return () => tools.delete(tool.name);
            },
        },
    }, settings);
    t.after(() => catalog.dispose());

    await catalog.refresh();
    assert.equal(tools.size, 0);
    const draft = { url, token: "", removeToken: false, fullAccess: true };
    assert.equal((await settings.save(draft)).fullAccess, true);
    assert.ok(!JSON.stringify(await store.readRecord()).includes(testToken));
    await catalog.refresh();
    assert.equal(tools.size, 2);
    const definition = tools.get("mcp__siyuan_plugin__block");
    assert.deepEqual(definition.parameters, inputSchema);
    const args = { action: "append", data: "New fixture block" };
    assert.deepEqual((await definition.execute(args, {})).structuredContent, { id: blockID });
    assert.deepEqual(calls, [{ name: "block", arguments: args }]);
    await catalog.refresh();
    assert.equal(tools.get(definition.name), definition);

    exposed = false;
    await catalog.refresh();
    assert.ok(!tools.has(definition.name));
    await assert.rejects(definition.execute(args, {}), /no longer available/);
    exposed = true;
    await catalog.refresh();
    const current = tools.get(definition.name);
    await settings.save({ ...draft, fullAccess: false });
    await assert.rejects(current.execute(args, {}), /connection has changed/);
    await catalog.refresh();
    assert.equal(tools.size, 0);
    assert.equal(calls.length, 1);
});
