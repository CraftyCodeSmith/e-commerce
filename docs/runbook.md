# Environment, Secrets & Runbook

**Project:** Next.js End-to-End E-Commerce Store  
**Status:** Draft

---

## 1. `.env.example`

```env
NODE_ENV=development
APP_URL=http://localhost:3000
DATABASE_URL=postgresql://app:app@localhost:5432/store
REDIS_URL=redis://localhost:6379
ELASTICSEARCH_URL=http://localhost:9200
QDRANT_URL=http://localhost:6333
QDRANT_COLLECTION=catalog_embeddings

S3_ENDPOINT=http://localhost:9000
S3_REGION=ap-south-1
S3_BUCKET=store-artifacts
S3_ACCESS_KEY=
S3_SECRET_KEY=

BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000
PAYMENT_PROVIDER=stripe
PAYMENT_WEBHOOK_SECRET=
PAYMENT_API_KEY=

SMTP_HOST=localhost
SMTP_PORT=1025
SMS_PROVIDER_KEY=
WHATSAPP_API_KEY=

EMBEDDING_API_KEY=
LLM_API_KEY=
```

> Never commit real secrets. Generate `BETTER_AUTH_SECRET` and `PAYMENT_WEBHOOK_SECRET` per environment. Better Auth manages sessions and tokens internally.

---

## 2. Ops Runbook

### Boot local stack

```bash
docker compose up -d
npm run db:migrate
```

### Start app & worker

```bash
# Terminal 1
npm run dev

# Terminal 2
npx tsx src/worker.ts
```

Source lives under `src/` (App Router in `src/app/`, DB schema in `src/db/schema.ts`, worker in `src/worker.ts`). Config, `public/`, and `.env.*` stay at the project root.

In production, run the worker as a separate container or systemd service with a restart policy.

### Stuck reservation sweep

Run the expired-hold release job and inspect:

```sql
SELECT * FROM inventory_reservations
WHERE status = 'HELD' AND expires_at < now();
```

### Dead-letter replay

1. Inspect failed BullMQ job payload.
2. Verify `webhook_events` / `idempotency_keys` state.
3. Fix downstream config.
4. Retry job with original `jobId`.

### Health checks

- `GET /api/health` — probes DB, Redis, Elasticsearch, Qdrant.
- Nginx upstream logs via `journalctl`.
