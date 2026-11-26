import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { loadConfig } from "../lib/config.js";

// Builds the request handler. `getDb` returns a Firestore-like object with
// collection(name).add(doc); it is injected so the handler can be tested
// without a real database.
export function createHandler({ getDb, allowedOrigins, collection, now = () => new Date() }) {
    return async function handler(req, res) {
        const origin = req.headers.origin;

        if (allowedOrigins.includes(origin)) {
            res.setHeader("Access-Control-Allow-Origin", origin);
        }
        res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");

        if (req.method === "OPTIONS") return res.status(200).end();

        if (req.method !== "POST") {
            return res.status(405).json({ error: "Method not allowed" });
        }

        if (!allowedOrigins.includes(origin)) {
            return res.status(403).json({ error: "Origin not allowed" });
        }
        console.log(req.body);
        const { interactive, target, session, device, os } = req.body;
        if (!interactive || !target || !session) {
            return res.status(400).json({ error: "Missing fields" });
        }

        try {
            const docRef = await getDb().collection(collection).add({
                interactive,
                target,
                session,
                device: device || "unknown",
                os: os || "unknown",
                timestamp: now().toISOString()
            });
            res.status(200).json({ ok: true, id: docRef.id });
        } catch (err) {
            res.status(500).json({ error: "Internal error saving document", detail: err.message });
        }
    };
}

const config = loadConfig();

// Firestore is initialised once. With FIRESTORE_EMULATOR_HOST set, the Admin
// SDK talks to the local emulator and needs no credentials.
let db;
function getDefaultDb() {
    if (!db) {
        if (!getApps().length) {
            initializeApp(config.serviceAccount
                ? { credential: cert(config.serviceAccount) }
                : { projectId: config.projectId });
        }
        db = getFirestore();
    }
    return db;
}

// Default export used by Vercel (api/register.js -> POST /api/register).
export default createHandler({
    getDb: getDefaultDb,
    allowedOrigins: config.allowedOrigins,
    collection: config.collection
});
