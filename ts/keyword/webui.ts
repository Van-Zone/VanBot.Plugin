//
// 词库控制台 WebUI — 本地 HTTP 服务
// 作者: ZiYi
//
import http from "http";
import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = process.cwd();
const PLUGIN_DATA = path.join(ROOT_DIR, "Van_keyword");
const CONFIG_FILE = path.join(PLUGIN_DATA, "config.json");

let server: http.Server | null = null;

// ---------- 工具 ----------

// 优先取与本文件同目录的 webui.html，兼容被编译到别处的发布形态
function webuiHtmlPath(): string {
    const candidates = [
        path.join(HERE, "webui.html"),
        path.join(ROOT_DIR, "plugin", "keyword", "webui.html"),
        path.join(ROOT_DIR, "user", "plugin", "keyword", "webui.html"),
        path.join(ROOT_DIR, "user2", "plugin", "keyword", "webui.html"),
    ];
    for (const p of candidates) if (fs.existsSync(p)) return p;
    return candidates[0];
}

async function listSelfIds(): Promise<string[]> {
    try {
        const entries = await fsp.readdir(PLUGIN_DATA, { withFileTypes: true });
        return entries.filter(e => e.isDirectory()).map(e => e.name);
    } catch { return []; }
}

async function listLexicons(selfId: string): Promise<string[]> {
    try {
        const files = await fsp.readdir(path.join(PLUGIN_DATA, selfId, "lexicon"));
        return files.filter(f => f.endsWith(".json")).map(f => f.replace(/\.json$/, ""));
    } catch { return []; }
}

async function readJson(file: string): Promise<any> {
    return JSON.parse(await fsp.readFile(file, "utf8"));
}

async function writeJson(file: string, data: any): Promise<void> {
    await fsp.writeFile(file, JSON.stringify(data, null, 2), "utf8");
}

// ---------- API ----------

async function handleGet(url: URL): Promise<{ status: number; body: any }> {
    const parts = url.pathname.split("/").filter(Boolean);

    if (parts[1] === "selfids") return { status: 200, body: await listSelfIds() };

    if (parts[1] === "lexicons") {
        return { status: 200, body: await listLexicons(url.searchParams.get("selfId") || "") };
    }

    if (parts[1] === "lexicon" && url.searchParams.has("name")) {
        const selfId = url.searchParams.get("selfId") || "";
        const name = url.searchParams.get("name") || "";
        try {
            return { status: 200, body: await readJson(path.join(PLUGIN_DATA, selfId, "lexicon", `${name}.json`)) };
        } catch (e: any) { return { status: 404, body: { error: e.message } }; }
    }

    if (parts[1] === "tags") {
        try {
            const cfg = await readJson(CONFIG_FILE);
            return { status: 200, body: cfg.value || {} };
        } catch (e: any) { return { status: 500, body: { error: e.message } }; }
    }

    if (parts[1] === "tasks") {
        const selfId = url.searchParams.get("selfId") || "";
        try {
            return { status: 200, body: await readJson(path.join(PLUGIN_DATA, selfId, "tasks.json")) };
        } catch { return { status: 200, body: { work: [] } }; }
    }

    if (parts[1] === "data") {
        const selfId = url.searchParams.get("selfId") || "";
        try {
            return { status: 200, body: await readJson(path.join(PLUGIN_DATA, selfId, "data.json")) };
        } catch { return { status: 200, body: { work: [] } }; }
    }

    return { status: 404, body: { error: "not found" } };
}

async function handlePost(url: URL, rawBody: string): Promise<{ status: number; body: any }> {
    const parts = url.pathname.split("/").filter(Boolean);
    let body: any;
    try { body = JSON.parse(rawBody); } catch { return { status: 400, body: { error: "invalid json" } }; }

    if (parts[1] === "lexicon") {
        try {
            await writeJson(path.join(PLUGIN_DATA, body.selfId, "lexicon", `${body.name}.json`), body.data);
            return { status: 200, body: { ok: true } };
        } catch (e: any) { return { status: 500, body: { error: e.message } }; }
    }

    if (parts[1] === "tags") {
        try {
            const cfg = await readJson(CONFIG_FILE);
            cfg.value = body;
            await writeJson(CONFIG_FILE, cfg);
            return { status: 200, body: { ok: true } };
        } catch (e: any) { return { status: 500, body: { error: e.message } }; }
    }

    if (parts[1] === "data") {
        try {
            await writeJson(path.join(PLUGIN_DATA, body.selfId, "data.json"), body.data);
            return { status: 200, body: { ok: true } };
        } catch (e: any) { return { status: 500, body: { error: e.message } }; }
    }

    if (parts[1] === "tasks" && parts[2] === "del") {
        try {
            const file = path.join(PLUGIN_DATA, body.selfId, "tasks.json");
            const data = await readJson(file);
            data.work.splice(body.index, 1);
            await writeJson(file, data);
            return { status: 200, body: { ok: true } };
        } catch (e: any) { return { status: 500, body: { error: e.message } }; }
    }

    return { status: 404, body: { error: "not found" } };
}

// ---------- 启动 ----------

export function startKeywordWebUI(port: number = 8899): http.Server {
    if (server) return server;

    server = http.createServer(async (req, res) => {
        try {
            const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
            res.setHeader("Access-Control-Allow-Headers", "Content-Type");
            if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }

            if (url.pathname.startsWith("/api/")) {
                const result = req.method === "GET"
                    ? await handleGet(url)
                    : req.method === "POST"
                        ? await handlePost(url, await readBody(req))
                        : { status: 405, body: { error: "method not allowed" } };
                res.writeHead(result.status, { "Content-Type": "application/json; charset=utf-8" });
                res.end(JSON.stringify(result.body));
                return;
            }

            // 主页
            res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
            try { res.end(await fsp.readFile(webuiHtmlPath(), "utf8")); }
            catch { res.end("<h1>webui.html 未找到</h1>"); }
        } catch (e: any) {
            res.writeHead(500, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: e.message }));
        }
    });

    server.listen(port, "127.0.0.1", () => {
        console.log(`[keyword] 控制台已启动: http://127.0.0.1:${port}/`);
    });
    server.on("error", (e: any) => {
        if (e.code === "EADDRINUSE") {
            console.warn(`[keyword] 控制台端口 ${port} 被占用，未能启动`);
        } else {
            console.error("[keyword] 控制台启动失败:", e?.message || e);
        }
    });
    return server;
}

function readBody(req: http.IncomingMessage): Promise<string> {
    return new Promise(resolve => {
        let body = "";
        req.on("data", c => body += c);
        req.on("end", () => resolve(body));
    });
}

export function stopKeywordWebUI(): void {
    if (server) { server.close(); server = null; }
}
