import { SiYuanError } from "./siyuan.js";

const method = "siyuan-dsh-plugin/settings";

function validDraft(draft) {
    return typeof draft?.url === "string" && draft.url.length <= 2048 &&
        typeof draft.token === "string" && draft.token.length <= 4096 && typeof draft.removeToken === "boolean" &&
        (draft.fullAccess === undefined || typeof draft.fullAccess === "boolean");
}

export function registerSettingsRoute(connection, settings, onSaved = () => {}) {
    // Harness 连接层只向已认证的所有者开放注册的 /api 路由。
    return connection.fetch.register({
        path: `/api/${method}`,
        methods: ["POST"],
        requestBody: "buffered",
        async fetch(request) {
            if (request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json") {
                return new Response(null, { status: 415 });
            }
            let message;
            try {
                message = await request.json();
            } catch {
                return new Response(null, { status: 400 });
            }
            if (message?.type !== "client-request" || message.method !== method || typeof message.rpcId !== "string") {
                return new Response(null, { status: 400 });
            }
            const reply = (result) => Response.json({ type: "server-response", rpcId: message.rpcId, result }, {
                headers: { "Cache-Control": "no-store" },
            });
            const { action, draft } = message.payload ?? {};
            try {
                let value;
                if (action === "read") value = await settings.read();
                else if (action === "save" && validDraft(draft)) {
                    value = await settings.save(draft);
                    onSaved();
                }
                else if (action === "test" && validDraft(draft)) {
                    await settings.test(draft, request.signal);
                    value = null;
                } else throw new SiYuanError("Enter a valid connection configuration.");
                return reply({ ok: true, value });
            } catch (error) {
                return reply({ ok: false, error: {
                    code: `siyuan/${error instanceof SiYuanError ? error.code : "unavailable"}`,
                    message: error instanceof SiYuanError ? error.message : "Could not update the SiYuan connection settings.",
                    details: {},
                } });
            }
        },
    });
}
