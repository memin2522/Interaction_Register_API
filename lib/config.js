// Reads the configuration from environment variables (see .env.example).

const parseList = (value) =>
    (value || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

export function loadConfig(env = process.env) {
    return {
        // Exact Origin values allowed to register interactions. Write them
        // without a trailing slash: browsers never send one in the Origin header.
        allowedOrigins: parseList(env.ALLOWED_ORIGINS),
        collection: env.FIRESTORE_COLLECTION || "interactions",
        // Full JSON of a Firebase service account. Empty when using the emulator.
        serviceAccount: env.FIREBASE_SERVICE_ACCOUNT ? JSON.parse(env.FIREBASE_SERVICE_ACCOUNT) : null,
        projectId: env.FIREBASE_PROJECT_ID || "demo-interaction-register",
        port: Number(env.PORT) || 3000
    };
}
