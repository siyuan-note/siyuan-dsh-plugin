window.__ModuleLoader__.load({
    id: "siyuan-dsh-plugin",
    factory(require) {
        const { createElement: h, useEffect, useId, useRef, useState } = require("react");
        const { Button } = require("@deepseek-ai/dsh-client-ui-primitives");
        const stylesheet = `
            .siyuan-connection { display: grid; gap: 12px; font-size: 13px; }
            .siyuan-connection :is(h3, p) { margin: 0; }
            .siyuan-connection form { display: grid; gap: 12px; max-width: 480px; }
            .siyuan-connection label { display: grid; gap: 6px; }
            .siyuan-connection input:not([type=checkbox]) {
                min-width: 0; min-height: 34px; box-sizing: border-box; padding: 6px 10px;
                background: transparent; color: inherit; font: inherit; border-radius: 6px;
                border: 1px solid var(--dsw-alias-border-l1);
            }
            .siyuan-connection small { color: var(--dsw-alias-label-secondary); }
            .siyuan-connection .siyuan-connection-option { display: flex; align-items: center; }
            .siyuan-connection-actions { display: flex; flex-wrap: wrap; gap: 8px; }
            .siyuan-connection [role=alert] { color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere; }
        `;
        const dictionary = {
            en: {
                title: "SiYuan connection", url: "MCP URL", token: "SiYuan API token",
                tokenHint: "Find the API token in SiYuan under Settings - Authentication.",
                savedToken: "Token configured. Leave blank to keep it.",
                remove: "Remove token on save", test: "Test connection", save: "Save", retry: "Retry",
                fullAccess: "Enable all exposed SiYuan MCP tools",
                fullAccessHint: "Lets Harness use the tools you expose in SiYuan, including writing and deleting content.",
                loading: "Loading connection settings...", testing: "Testing connection...", saving: "Saving...",
                saved: "Connection settings saved.", connected: "Connected. SiYuan search and read tools are available.",
                connectedFull: "Connected. Harness can discover the MCP tools exposed by SiYuan.",
                unavailable: "Could not open the SiYuan connection settings.",
                invalidURL: "Use an HTTPS or local HTTP address ending in /mcp, without a query or fragment.",
                invalidToken: "Enter a valid SiYuan API token.", missingToken: "Enter a SiYuan API token.",
                changedURL: "Enter the token for the new address or remove the saved token.",
                denied: "SiYuan denied access. Check the token and workspace access.",
                timeout: "The SiYuan connection timed out.", unreachable: "Could not reach SiYuan. Check that it is running and verify the MCP URL.",
                missingTools: "Connected. Enable the search and block tools in SiYuan’s MCP exposure settings.",
                noExposedTools: "Connected. Expose at least one MCP tool in SiYuan’s settings.",
            },
            zh: {
                title: "思源连接", url: "MCP 地址", token: "思源 API Token",
                tokenHint: "在思源的「设置 - 鉴权」中查看 API Token",
                savedToken: "已配置 Token，留空可保留",
                remove: "保存时移除 Token", test: "测试连接", save: "保存", retry: "重试",
                fullAccess: "启用思源开放的全部 MCP 工具",
                fullAccessHint: "允许 Harness 调用思源对外开放的工具，包括写入和删除内容",
                loading: "正在读取连接设置...", testing: "正在测试连接...", saving: "正在保存...",
                saved: "已保存连接设置", connected: "连接成功，可以搜索和读取思源笔记",
                connectedFull: "连接成功，Harness 可以发现思源对外开放的 MCP 工具",
                unavailable: "无法打开思源连接设置",
                invalidURL: "请输入以 /mcp 结尾的 HTTPS 或本机 HTTP 地址，省略查询参数和片段",
                invalidToken: "请输入有效的思源 API Token", missingToken: "请输入思源 API Token",
                changedURL: "请输入新地址的 Token，或移除已保存的 Token",
                denied: "思源拒绝访问，请检查 Token 和工作空间访问权限",
                timeout: "连接思源超时", unreachable: "无法连接思源，请确认思源正在运行并检查 MCP 地址",
                missingTools: "已连接，请在思源的 MCP 对外提供设置中开放 search 和 block 工具",
                noExposedTools: "已连接，请在思源的 MCP 对外提供设置中至少开放一个工具",
            },
        };

        function ConnectionForm({ t, call }) {
            const [settings, setSettings] = useState(null);
            const [url, setURL] = useState("");
            const [removeToken, setRemoveToken] = useState(false);
            const [fullAccess, setFullAccess] = useState(false);
            const [operation, setOperation] = useState("loading");
            const [feedback, setFeedback] = useState(null);
            const tokenInput = useRef(null);
            const pending = useRef(null);
            const accessHint = useId();

            async function perform(action) {
                if (pending.current) return;
                const controller = new AbortController();
                pending.current = controller;
                setOperation(action === "read" ? "loading" : action === "save" ? "saving" : "testing");
                setFeedback(null);
                try {
                    const draft = action === "read" ? undefined : { url, token: tokenInput.current.value, removeToken, fullAccess };
                    const result = await call(action, draft, controller.signal);
                    if (controller.signal.aborted) return;
                    if (action !== "test") {
                        setSettings(result);
                        setURL(result.url);
                        setRemoveToken(false);
                        setFullAccess(result.fullAccess);
                        if (tokenInput.current) tokenInput.current.value = "";
                    }
                    if (action === "save") setFeedback({ text: t("saved") });
                    if (action === "test") setFeedback({ text: t(fullAccess ? "connectedFull" : "connected") });
                } catch (error) {
                    if (!controller.signal.aborted) {
                        const key = typeof error?.code === "string" ? error.code.split("/")[1] : undefined;
                        const message = Object.hasOwn(dictionary.en, key) ? t(key) : t("unavailable");
                        setFeedback({ error: true, text: message });
                    }
                } finally {
                    if (pending.current === controller) {
                        pending.current = null;
                        setOperation(null);
                    }
                }
            }

            useEffect(() => {
                perform("read");
                return () => {
                    pending.current?.abort();
                    pending.current = null;
                };
            }, []);

            return h("section", { className: "siyuan-connection", "aria-label": t("title") },
                h("h3", null, t("title")),
                settings && h("form", {
                    onSubmit: (event) => { event.preventDefault(); perform("save"); },
                },
                h("label", null, t("url"), h("input", {
                    type: "url", value: url, required: true, maxLength: 2048,
                    disabled: Boolean(operation), spellCheck: false,
                    onChange: (event) => { setURL(event.target.value); setFeedback(null); },
                })),
                h("label", null, t("token"), h("input", {
                    ref: tokenInput, type: "password", autoComplete: "new-password", maxLength: 4096,
                    disabled: Boolean(operation) || removeToken,
                    placeholder: settings.tokenConfigured ? t("savedToken") : "",
                    onChange: () => setFeedback(null),
                }), h("small", null, t("tokenHint"))),
                settings.tokenConfigured && h("label", { className: "siyuan-connection-option" }, h("input", {
                    type: "checkbox", checked: removeToken, disabled: Boolean(operation),
                    onChange: (event) => { setRemoveToken(event.target.checked); setFeedback(null); },
                }), t("remove")),
                h("div", null,
                    h("label", { className: "siyuan-connection-option" }, h("input", {
                        type: "checkbox", checked: fullAccess, disabled: Boolean(operation),
                        "aria-describedby": accessHint,
                        onChange: (event) => { setFullAccess(event.target.checked); setFeedback(null); },
                    }), t("fullAccess")),
                    h("small", { id: accessHint }, t("fullAccessHint")),
                ),
                h("div", { className: "siyuan-connection-actions" },
                    h(Button, { type: "button", disabled: Boolean(operation) || removeToken, onClick: () => perform("test") }, t("test")),
                    h(Button, { type: "submit", variant: "primary", disabled: Boolean(operation) }, t("save")),
                )),
                !settings && !operation && h(Button, { type: "button", onClick: () => perform("read") }, t("retry")),
                operation && h("p", { role: "status" }, t(operation)),
                feedback && h("p", { role: feedback.error ? "alert" : "status" }, feedback.text),
            );
        }

        return {
            inject: ["connection", "locale", "slots"],
            apply(ctx) {
                ctx.effect(() => ctx.locale.register("siyuanConnection", dictionary));
                ctx.effect(() => {
                    const style = document.createElement("style");
                    style.textContent = stylesheet;
                    document.head.append(style);
                    return () => style.remove();
                });
                ctx.slots.inject("plugins.bundle.config", () => ctx.slots.register({
                    name: "plugins.bundle.config",
                    key: "siyuan-dsh-plugin",
                    locale: "siyuanConnection",
                    inject: () => ({
                        async call(action, draft, signal) {
                            const reply = await ctx.connection.rpc.call(
                                "/api", "siyuan-dsh-plugin/settings", { action, draft }, signal,
                            );
                            if (!reply.ok) throw Object.assign(new Error(reply.error.message), { code: reply.error.code });
                            return reply.value;
                        },
                    }),
                }, ConnectionForm));
            },
        };
    },
});
