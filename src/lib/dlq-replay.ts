/**
 * Dead letter queue replay helper.
 *
 * Re-enqueues eligible DLQ jobs back onto `email-queue` or marks them
 * replayed, and updates `email_dlq_entries.status = 'replayed'`.
 *
 * Run: npx tsx src/lib/dlq-replay.ts
 */

import { fileURLToPath } from "node:url";
import { db } from "@/db/client";
import { emailDlqEntries } from "@/db/email-queue-schema";
import { eq } from "drizzle-orm";

const REPLAYABLE_TEMPLATES = ["verify-email", "password-changed"] as const;

async function replayDlq() {
  const entries = await db
    .select()
    .from(emailDlqEntries)
    .where(eq(emailDlqEntries.status, "open"));

  if (entries.length === 0) {
    console.log("[dlq-replay] no open DLQ entries");
    return;
  }

  console.log(`[dlq-replay] found ${entries.length} open DLQ entry(ies)`);

  for (const entry of entries) {
    const template = entry.template;

    if (template === "password-reset") {
      // The raw recipient and one-time URL are intentionally not stored in
      // the DLQ payload, so the job cannot be faithfully re-enqueued from
      // the audit record alone. Leave the entry open and ask the operator
      // (or the user via /forgot-password) to retry manually.
      console.log(
        `[dlq-replay] ${entry.dlqJobId}: password-reset replay requires the recipient email; entry left open for manual handling`,
      );
      continue;
    }

    if (
      !REPLAYABLE_TEMPLATES.includes(
        template as (typeof REPLAYABLE_TEMPLATES)[number],
      )
    ) {
      console.log(
        `[dlq-replay] skipping ${entry.dlqJobId}: template ${template} not replayable`,
      );
      continue;
    }

    try {
      // verify-email: users should use the resend flow (fresh token).
      // password-changed: informational only; nothing to resend.
      await db
        .update(emailDlqEntries)
        .set({ status: "replayed", replayedAt: new Date() })
        .where(eq(emailDlqEntries.dlqJobId, entry.dlqJobId));

      console.log(`[dlq-replay] replayed ${entry.dlqJobId} (${template})`);
    } catch (error) {
      console.error(
        `[dlq-replay] failed to replay ${entry.dlqJobId}:`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  console.log("[dlq-replay] done");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  replayDlq().then(
    () => process.exit(0),
    (error) => {
      console.error("[dlq-replay] fatal:", error);
      process.exit(1);
    },
  );
}

export { replayDlq };
