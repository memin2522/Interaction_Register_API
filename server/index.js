// Local adapter: serves the same handler Vercel uses, plus GET /health.
// Not needed on Vercel.
import express from "express";
import handler from "../api/register.js";
import { loadConfig } from "../lib/config.js";

export function createServer(registerHandler = handler) {
    const app = express();
    app.use(express.json());
    app.get("/health", (_req, res) => res.type("text/plain").send("OK"));
    app.all("/api/register", (req, res) => registerHandler(req, res));
    return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const { port } = loadConfig();
    createServer().listen(port, () => {
        console.log(`Interaction Register API listening on http://localhost:${port}`);
    });
}
