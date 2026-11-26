import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../api/register.js";
import { loadConfig } from "../lib/config.js";
import { createServer } from "../server/index.js";

const ORIGIN = "https://app.example.test";
const FIXED_DATE = new Date("2026-01-02T03:04:05.000Z");

// Minimal stand-ins for the Vercel/Express request and response objects.
const makeRes = () => {
    const res = {
        statusCode: null,
        headers: {},
        body: undefined,
        ended: false,
        setHeader(name, value) { this.headers[name] = value; },
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; this.ended = true; return this; },
        end() { this.ended = true; return this; }
    };
    return res;
};
const makeReq = ({ method = "POST", origin = ORIGIN, body = {} } = {}) => ({
    method,
    headers: origin === null ? {} : { origin },
    body
});

const validBody = { interactive: "demo-app", target: "card-1", session: "abc-123", device: "mobile", os: "UA" };

let saved;
let failWith;
const fakeDb = () => ({
    collection: (name) => ({
        add: async (doc) => {
            if (failWith) throw new Error(failWith);
            saved.push({ name, doc });
            return { id: "doc-1" };
        }
    })
});

const handler = createHandler({ getDb: fakeDb, allowedOrigins: [ORIGIN], collection: "interactions", now: () => FIXED_DATE });

beforeEach(() => { saved = []; failWith = null; });

// Silence the request-body log of the handler during tests.
console.log = () => {};

describe("POST /api/register", () => {
    test("stores a valid record and returns its id", async () => {
        const res = makeRes();
        await handler(makeReq({ body: validBody }), res);
        assert.equal(res.statusCode, 200);
        assert.deepEqual(res.body, { ok: true, id: "doc-1" });
        assert.deepEqual(saved, [{
            name: "interactions",
            doc: { ...validBody, timestamp: "2026-01-02T03:04:05.000Z" }
        }]);
        assert.equal(res.headers["Access-Control-Allow-Origin"], ORIGIN);
    });

    test("device and os default to \"unknown\"", async () => {
        const res = makeRes();
        await handler(makeReq({ body: { interactive: "a", target: "b", session: "c" } }), res);
        assert.equal(res.statusCode, 200);
        assert.equal(saved[0].doc.device, "unknown");
        assert.equal(saved[0].doc.os, "unknown");
    });

    for (const field of ["interactive", "target", "session"]) {
        test(`returns 400 when ${field} is missing`, async () => {
            const body = { ...validBody };
            delete body[field];
            const res = makeRes();
            await handler(makeReq({ body }), res);
            assert.equal(res.statusCode, 400);
            assert.deepEqual(res.body, { error: "Missing fields" });
            assert.equal(saved.length, 0);
        });
    }

    test("returns 403 for an origin that is not allowed", async () => {
        const res = makeRes();
        await handler(makeReq({ origin: "https://other.example.test", body: validBody }), res);
        assert.equal(res.statusCode, 403);
        assert.deepEqual(res.body, { error: "Origin not allowed" });
        assert.equal(res.headers["Access-Control-Allow-Origin"], undefined);
        assert.equal(saved.length, 0);
    });

    test("returns 403 when the request has no Origin header", async () => {
        const res = makeRes();
        await handler(makeReq({ origin: null, body: validBody }), res);
        assert.equal(res.statusCode, 403);
    });

    test("an allowed origin written with a trailing slash never matches (known behaviour)", async () => {
        const slashHandler = createHandler({ getDb: fakeDb, allowedOrigins: [`${ORIGIN}/`], collection: "interactions" });
        const res = makeRes();
        await slashHandler(makeReq({ body: validBody }), res);
        assert.equal(res.statusCode, 403);
    });

    test("returns 405 for other methods", async () => {
        const res = makeRes();
        await handler(makeReq({ method: "GET" }), res);
        assert.equal(res.statusCode, 405);
        assert.deepEqual(res.body, { error: "Method not allowed" });
    });

    test("answers the CORS preflight with 200", async () => {
        const res = makeRes();
        await handler(makeReq({ method: "OPTIONS" }), res);
        assert.equal(res.statusCode, 200);
        assert.ok(res.ended);
        assert.equal(res.headers["Access-Control-Allow-Methods"], "POST, OPTIONS");
        assert.equal(res.headers["Access-Control-Allow-Headers"], "Content-Type");
    });

    test("returns 500 with the error message when saving fails", async () => {
        failWith = "database unavailable";
        const res = makeRes();
        await handler(makeReq({ body: validBody }), res);
        assert.equal(res.statusCode, 500);
        assert.deepEqual(res.body, { error: "Internal error saving document", detail: "database unavailable" });
    });

    test("uses the configured collection", async () => {
        const custom = createHandler({ getDb: fakeDb, allowedOrigins: [ORIGIN], collection: "events" });
        await custom(makeReq({ body: validBody }), makeRes());
        assert.equal(saved[0].name, "events");
    });
});

describe("configuration", () => {
    test("parses a comma-separated list of origins", () => {
        const config = loadConfig({ ALLOWED_ORIGINS: " https://a.test , https://b.test,," });
        assert.deepEqual(config.allowedOrigins, ["https://a.test", "https://b.test"]);
    });

    test("has safe defaults", () => {
        const config = loadConfig({});
        assert.deepEqual(config.allowedOrigins, []);
        assert.equal(config.collection, "interactions");
        assert.equal(config.serviceAccount, null);
        assert.equal(config.port, 3000);
    });

    test("parses the service account JSON", () => {
        const config = loadConfig({ FIREBASE_SERVICE_ACCOUNT: "{\"project_id\":\"p\"}" });
        assert.deepEqual(config.serviceAccount, { project_id: "p" });
    });
});

describe("local server", () => {
    test("GET /health answers OK and /api/register reaches the handler", async () => {
        const server = createServer(handler).listen(0);
        await new Promise((resolve) => server.once("listening", resolve));
        const base = `http://127.0.0.1:${server.address().port}`;
        try {
            const health = await fetch(`${base}/health`);
            assert.equal(health.status, 200);
            assert.equal(await health.text(), "OK");

            const register = await fetch(`${base}/api/register`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Origin: ORIGIN },
                body: JSON.stringify(validBody)
            });
            assert.equal(register.status, 200);
            assert.deepEqual(await register.json(), { ok: true, id: "doc-1" });
        } finally {
            server.close();
        }
    });
});
