import { credentialKey, credentialRef } from "@deepseek-ai/dsh-credentials";
import { createSiYuan, defaultEndpoint, parseEndpoint, SiYuanError } from "./siyuan.js";

const connectionKey = credentialKey("siyuan-dsh-plugin", "connection");
const legacyToken = credentialRef("SIYUAN_API_TOKEN");

function validURL(value) {
    try {
        return parseEndpoint(value).href;
    } catch {
        return undefined;
    }
}

function publicSettings(connection) {
    return {
        url: validURL(connection.url) ?? defaultEndpoint,
        tokenConfigured: Boolean(connection.token),
        fullAccess: connection.fullAccess,
    };
}

function storedConnection(record) {
    if (record?.kind !== "grant") return undefined;
    const { url, token, fullAccess = false } = record.payload;
    if (typeof url !== "string" || (typeof token !== "string" && token !== null && token !== undefined)) {
        throw new SiYuanError("Could not read the saved SiYuan connection.");
    }
    return { url, token, fullAccess: fullAccess === true };
}

function withLegacyToken(connection, fallback) {
    if (!connection) return fallback;
    if (connection.token !== undefined) return connection;
    return { ...connection, token: connection.url === validURL(fallback.url) ? fallback.token : null };
}

function editConnection(current, draft) {
    const url = parseEndpoint(draft.url).href;
    const fullAccess = draft.fullAccess ?? current.fullAccess;
    if (draft.removeToken) return { url, token: null, fullAccess };

    const token = draft.token.trim();
    if (token && (token.length > 4096 || !/^[!-~]+$/.test(token))) {
        throw new SiYuanError("Enter a valid SiYuan API token.", "invalidToken");
    }
    if (token) return { url, token, fullAccess };

    // 更换地址时不复用已保存的凭据。
    if (url !== validURL(current.url) && current.token) {
        throw new SiYuanError("Enter an API token for the new MCP URL or remove the saved token.", "changedURL");
    }
    return { url, token: current.token ?? null, fullAccess };
}

export function clientFor(connection) {
    return createSiYuan({ url: connection.url, resolveToken: async () => connection.token });
}

export function createConnectionSettings(credentials, legacyUrl) {
    async function legacyConnection() {
        const token = (await credentials.resolve(legacyToken))?.value?.trim();
        return { url: legacyUrl, token: token ?? null, fullAccess: false };
    }

    async function currentConnection() {
        try {
            const connection = storedConnection(await credentials.readRecord(connectionKey));
            if (connection?.token !== undefined) return connection;
            return withLegacyToken(connection, await legacyConnection());
        } catch {
            throw new SiYuanError("Could not read the saved SiYuan connection.");
        }
    }

    return {
        async read() {
            return publicSettings(await currentConnection());
        },
        async save(draft) {
            const fallback = await legacyConnection();
            const record = await credentials.modifyRecord(connectionKey, async (current) => {
                const previous = storedConnection(current);
                const next = editConnection(withLegacyToken(previous, fallback), draft);
                if (previous?.token === undefined && !draft.removeToken && !draft.token.trim() && next.url === validURL(fallback.url)) {
                    // 保留旧配置中的 Token 引用，不把环境变量中的值写入磁盘。
                    if (!previous && !next.fullAccess) return undefined;
                    delete next.token;
                }
                return { kind: "grant", payload: next };
            });
            return publicSettings(withLegacyToken(storedConnection(record), fallback));
        },
        async test(draft, signal) {
            const connection = editConnection(await currentConnection(), draft);
            return clientFor(connection).status(signal, connection.fullAccess);
        },
        connection: currentConnection,
        client: async () => clientFor(await currentConnection()),
    };
}
