# Interaction Register API

API HTTP mínima que recibe **registros de interacción** enviados por
aplicaciones web (por ejemplo, experiencias WebAR que avisan cuando el
usuario detecta una imagen) y los guarda en **Firestore**. Se despliega como
función serverless en Vercel o, en local, con Docker y el emulador de
Firestore.

Versión 1.0.0 · Semillero de investigación Gamedev · 2026

## Endpoint

`POST /api/register` (también responde a `OPTIONS` para el preflight de CORS)

| Campo | Obligatorio | Descripción |
|---|---|---|
| `interactive` | sí | Identificador de la aplicación que envía |
| `target` | sí | Qué se detectó (imagen, tarjeta…) |
| `session` | sí | Identificador de sesión |
| `device` | no | `mobile` / `desktop` (por defecto `"unknown"`) |
| `os` | no | userAgent del navegador (por defecto `"unknown"`) |

El servidor agrega `timestamp` (ISO 8601) y guarda el documento en la
colección configurada.

| Código | Cuándo | Cuerpo |
|---|---|---|
| 200 | Preflight `OPTIONS` | vacío |
| 200 | Guardado | `{"ok": true, "id": "<id>"}` |
| 400 | Falta `interactive`, `target` o `session` | `{"error": "Missing fields"}` |
| 403 | Origen no permitido | `{"error": "Origin not allowed"}` |
| 405 | Otro método | `{"error": "Method not allowed"}` |
| 500 | Error al guardar | `{"error": "Internal error saving document", "detail": "..."}` |

El servidor local agrega `GET /health`, que responde `OK`.

## Configuración

Copia `.env.example` a `.env`.

| Variable | Por defecto | Descripción |
|---|---|---|
| `ALLOWED_ORIGINS` | (vacío: rechaza todo) | Orígenes permitidos separados por comas, **sin barra final** |
| `FIRESTORE_COLLECTION` | `interactions` | Colección donde se guardan los registros |
| `FIREBASE_SERVICE_ACCOUNT` | (vacío) | JSON de la cuenta de servicio, solo en producción. Nunca lo subas al repositorio |
| `FIREBASE_PROJECT_ID` | `demo-interaction-register` | Proyecto usado con el emulador |
| `FIRESTORE_EMULATOR_HOST` | (lo pone docker-compose) | Host del emulador; si está definido, no se usan credenciales |
| `PORT` | `3000` | Puerto del servidor local |
| `API_PORT`, `FIRESTORE_EMULATOR_PORT` | `3000`, `8080` | Puertos publicados por docker-compose |

## Ejecución local con Docker

Requiere Docker con Compose v2.24+.

```bash
cp .env.example .env
docker compose up --build -d
curl http://localhost:3000/health          # OK
curl -X POST http://localhost:3000/api/register \
  -H "Origin: http://localhost:8000" -H "Content-Type: application/json" \
  -d '{"interactive":"demo","target":"card-1","session":"s-1"}'
docker compose down
```

## Ejecución local sin Docker

Requiere Node.js 20+ y el emulador de Firestore (Firebase CLI y Java).

```bash
npm ci
npx firebase-tools emulators:start --only firestore --project demo-interaction-register
# en otra terminal:
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 ALLOWED_ORIGINS=http://localhost:8000 npm start
```

## Pruebas

```bash
npm ci
npm test      # 16 pruebas, sin base de datos (Firestore simulado)
```

## Despliegue en Vercel

1. Crea un proyecto de Firebase con una base de datos Firestore.
2. Genera una clave de cuenta de servicio (Configuración del proyecto →
   Cuentas de servicio).
3. En Vercel, crea el proyecto desde este repositorio y define
   `FIREBASE_SERVICE_ACCOUNT` (el JSON completo, como variable secreta),
   `ALLOWED_ORIGINS` y, si quieres, `FIRESTORE_COLLECTION`.
4. Despliega. El endpoint queda en `https://<tu-proyecto>.vercel.app/api/register`.

## Estructura

```
api/register.js     Función del endpoint (la que usa Vercel)
lib/config.js       Lectura de variables de entorno
server/index.js     Adaptador local (Express) con GET /health
tests/              Pruebas (node:test)
```

## Avisos

- Sin autenticación ni límite de peticiones: el único filtro es el origen.
- El cuerpo de cada petición se escribe en el log del servidor (incluye el
  userAgent).
- La respuesta 500 incluye el mensaje interno del error.
- Se guardan el userAgent y un identificador de sesión: informa a tus
  usuarios según la normativa aplicable.
