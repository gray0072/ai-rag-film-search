// A stand-in for the catalog part of the API, for the server rendering tests (npm run e2e:ssr): answers from JSON
// recorded from the real API (data/, three movies in en, ru and sv). Server rendering calls it as API_INTERNAL_URL.
//   node e2e/stub-api/server.mjs [port]     (default 4180)
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const port = Number(process.argv[2] ?? process.env.STUB_API_PORT ?? 4180);
const dataDir = path.join(import.meta.dirname, "data");

function readJson(name) {
    const file = path.join(dataDir, name);
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : undefined;
}

function locale(request) {
    const tag = (request.headers["accept-language"] ?? "en").split(",")[0].split("-")[0].trim();
    return ["en", "ru", "sv"].includes(tag) ? tag : "en";
}

function send(response, status, body) {
    response.writeHead(status, {
        "Content-Type": status < 400 ? "application/json" : "application/problem+json",
    });
    response.end(JSON.stringify(body));
}

const notFound = { type: "about:blank", title: "Not Found", status: 404 };

http.createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://stub");
    const lang = locale(request);
    // Requests are logged, so a test failure shows what server rendering asked for.
    console.log(`${request.method} ${url.pathname}${url.search} (${lang})`);

    if (request.method !== "GET") {
        return send(response, 405, { title: "Method Not Allowed", status: 405 });
    }
    if (url.pathname === "/health") {
        return send(response, 200, "Healthy");
    }
    if (url.pathname === "/api/genres") {
        return send(response, 200, readJson(`genres.${lang}.json`));
    }
    if (url.pathname === "/api/movies") {
        return send(response, 200, readJson(`movies.${lang}.json`));
    }
    const similar = /^\/api\/movies\/([0-9a-f-]+)\/similar$/.exec(url.pathname);
    if (similar) {
        return send(response, 200, []);
    }
    const movie = /^\/api\/movies\/([^/]+)$/.exec(url.pathname);
    if (movie) {
        const id = movie[1];
        if (!/^[0-9a-f-]{36}$/.test(id)) {
            return send(response, 400, { title: "Bad Request", status: 400 });
        }
        const body = readJson(`movie.${id}.${lang}.json`);
        return body ? send(response, 200, body) : send(response, 404, notFound);
    }
    return send(response, 404, notFound);
}).listen(port, () => {
    console.log(`Stub API on http://localhost:${port}`);
});
