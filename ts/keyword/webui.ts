//
// 词库控制台 WebUI — 本地 HTTP 服务
// 作者: ZiYi
//
import http from "http";
import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = process.cwd();
const PLUGIN_DATA = path.join(ROOT_DIR, "Van_keyword");
const CONFIG_FILE = path.join(PLUGIN_DATA, "config.json");

// 浏览器里任何网页都能向 127.0.0.1 发请求，所以"只监听本机"不等于有权限。
// token 存在插件数据目录，启动日志里带出来；没有 token 的请求一律不给数据。
const TOKEN_FILE = path.join(PLUGIN_DATA, ".webui-token");
const COOKIE_NAME = "kw_token";

let server: http.Server | null = null;

// ---------- 工具 ----------

function loadToken(): string {
    try {
        const t = fs.readFileSync(TOKEN_FILE, "utf8").trim();
        if (/^[a-f0-9]{32}$/.test(t)) return t;
    } catch {
        // 首次启动还没有文件
    }
    const t = crypto.randomBytes(16).toString("hex");
    fs.mkdirSync(PLUGIN_DATA, { recursive: true });
    fs.writeFileSync(TOKEN_FILE, t, { mode: 0o600 });
    return t;
}

const TOKEN = loadToken();

function sameToken(got: unknown): boolean {
    if (typeof got !== "string" || got.length === 0) return false;
    const a = Buffer.from(got);
    const b = Buffer.from(TOKEN);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function authed(req: http.IncomingMessage, url: URL): boolean {
    if (sameToken(url.searchParams.get("token"))) return true;
    const header = req.headers["x-kw-token"];
    if (sameToken(Array.isArray(header) ? header[0] : header)) return true;
    for (const part of String(req.headers.cookie ?? "").split(";")) {
        const i = part.indexOf("=");
        if (i < 0) continue;
        if (part.slice(0, i).trim() === COOKIE_NAME && sameToken(part.slice(i + 1).trim())) return true;
    }
    return false;
}

// 账号目录和词库名都是前端传上来的，直接 path.join 时 "../../config.json"
// 能写到插件数据目录外面去，所以先按单段名校验，再限定在基准目录内。
function segment(v: unknown): string {
    const s = String(v ?? "").trim();
    if (!s || s === "." || s === "..") return "";
    if (/[\\/\u0000]/.test(s)) return "";
    return s;
}

function inside(base: string, ...parts: string[]): string | null {
    const root = path.resolve(base);
    const target = path.resolve(root, ...parts);
    const rel = path.relative(root, target);
    if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) return null;
    return target;
}

function lexiconDir(selfId: string): string | null {
    const id = segment(selfId);
    return id ? inside(PLUGIN_DATA, id, "lexicon") : null;
}

function selfDir(selfId: unknown): string | null {
    const id = segment(selfId);
    return id ? inside(PLUGIN_DATA, id) : null;
}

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
    const dir = lexiconDir(selfId);
    if (!dir) return [];
    try {
        const files = await fsp.readdir(dir);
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
        const dir = lexiconDir(url.searchParams.get("selfId") || "");
        const name = segment(url.searchParams.get("name"));
        const file = dir && name ? inside(dir, `${name}.json`) : null;
        if (!file) return { status: 400, body: { error: "bad name" } };
        try {
            return { status: 200, body: await readJson(file) };
        } catch (e: any) { return { status: 404, body: { error: e.message } }; }
    }

    if (parts[1] === "tags") {
        try {
            const cfg = await readJson(CONFIG_FILE);
            return { status: 200, body: cfg.value || {} };
        } catch (e: any) { return { status: 500, body: { error: e.message } }; }
    }

    if (parts[1] === "tasks") {
        const dir = selfDir(url.searchParams.get("selfId"));
        const file = dir ? inside(dir, "tasks.json") : null;
        if (!file) return { status: 400, body: { error: "bad selfId" } };
        try {
            return { status: 200, body: await readJson(file) };
        } catch { return { status: 200, body: { work: [] } }; }
    }

    if (parts[1] === "data") {
        const dir = selfDir(url.searchParams.get("selfId"));
        const file = dir ? inside(dir, "data.json") : null;
        if (!file) return { status: 400, body: { error: "bad selfId" } };
        try {
            return { status: 200, body: await readJson(file) };
        } catch { return { status: 200, body: { work: [] } }; }
    }

    return { status: 404, body: { error: "not found" } };
}

async function handlePost(url: URL, rawBody: string): Promise<{ status: number; body: any }> {
    const parts = url.pathname.split("/").filter(Boolean);
    let body: any;
    try { body = JSON.parse(rawBody); } catch { return { status: 400, body: { error: "invalid json" } }; }

    if (parts[1] === "lexicon") {
        const dir = lexiconDir(body.selfId);
        const name = segment(body.name);
        const file = dir && name ? inside(dir, `${name}.json`) : null;
        if (!file) return { status: 400, body: { error: "bad name" } };
        try {
            await writeJson(file, body.data);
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
        const dir = selfDir(body.selfId);
        const file = dir ? inside(dir, "data.json") : null;
        if (!file) return { status: 400, body: { error: "bad selfId" } };
        try {
            await writeJson(file, body.data);
            return { status: 200, body: { ok: true } };
        } catch (e: any) { return { status: 500, body: { error: e.message } }; }
    }

    if (parts[1] === "tasks" && parts[2] === "del") {
        const dir = selfDir(body.selfId);
        const file = dir ? inside(dir, "tasks.json") : null;
        if (!file) return { status: 400, body: { error: "bad selfId" } };
        try {
            const data = await readJson(file);
            data.work.splice(body.index, 1);
            await writeJson(file, data);
            return { status: 200, body: { ok: true } };
        } catch (e: any) { return { status: 500, body: { error: e.message } }; }
    }

    return { status: 404, body: { error: "not found" } };
}

// ---------- 启动 ----------

const HINT_PAGE = [
    "<!doctype html><meta charset=\"utf-8\"><title>keyword 控制台</title>",
    "<p>请用启动日志里带 token 的地址打开，形如",
    "<code>http://127.0.0.1:8899/?token=...</code>。</p>",
    "<p>token 保存在插件数据目录的 <code>.webui-token</code>。</p>",
].join("");

export function startKeywordWebUI(port: number = 8899): http.Server {
    if (server) return server;

    server = http.createServer(async (req, res) => {
        try {
            const url = new URL(req.url ?? "/", `http://${req.headers.host || "127.0.0.1"}`);
            // 页面同源访问，不需要任何 CORS 头；带 * 等于把接口开放给浏览器里的任意网站
            res.setHeader("X-Content-Type-Options", "nosniff");
            res.setHeader("Referrer-Policy", "no-referrer");

            // 第一次从日志里的地址进来，换一个 HttpOnly cookie，后面直接开 / 就行
            if (req.method === "GET" && url.pathname === "/" && url.searchParams.has("token")) {
                if (!sameToken(url.searchParams.get("token"))) {
                    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
                    res.end("token 无效");
                    return;
                }
                res.writeHead(302, {
                    "Set-Cookie": `${COOKIE_NAME}=${TOKEN}; HttpOnly; SameSite=Strict; Path=/`,
                    Location: "/",
                });
                res.end();
                return;
            }

            if (url.pathname.startsWith("/api/")) {
                if (!authed(req, url)) {
                    res.writeHead(401, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
                    res.end(JSON.stringify({ error: "unauthorized" }));
                    return;
                }
                const result = req.method === "GET"
                    ? await handleGet(url)
                    : req.method === "POST"
                        ? await handlePost(url, await readBody(req))
                        : { status: 405, body: { error: "method not allowed" } };
                res.writeHead(result.status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
                res.end(JSON.stringify(result.body));
                return;
            }

            // 主页
            if (!authed(req, url)) {
                res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" });
                res.end(HINT_PAGE);
                return;
            }
            res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
            try { res.end(await fsp.readFile(webuiHtmlPath(), "utf8")); }
            catch { res.end("<h1>webui.html 未找到</h1>"); }
        } catch (e: any) {
            res.writeHead(500, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: e.message }));
        }
    });

    server.listen(port, "127.0.0.1", () => {
        console.log(`[keyword] 控制台已启动: http://127.0.0.1:${port}/?token=${TOKEN}`);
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
