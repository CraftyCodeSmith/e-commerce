import { db } from "@/db/client";
import { ledgerEntries } from "@/db/schema";

export type LedgerEntryInput = {
  accountCode: string;
  direction: "DEBIT" | "CREDIT";
  amountMinor: number;
  currency: string;
};

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function appendLedgerEntries(
  entries: LedgerEntryInput[],
  reference: { referenceType: string; referenceId: string },
  tx?: Tx,
): Promise<string[]> {
  const insertAll = async (t: Tx): Promise<string[]> => {
    if (entries.length === 0) return [];
    const currencies = new Set(entries.map((e) => e.currency));
    if (currencies.size !== 1) {
      throw new Error("entries must share one currency");
    }
    let debitSum = 0;
    let creditSum = 0;
    for (const e of entries) {
      if (!Number.isFinite(e.amountMinor) || e.amountMinor <= 0) {
        throw new Error("amountMinor must be > 0");
      }
      if (e.direction !== "DEBIT" && e.direction !== "CREDIT") {
        throw new Error("invalid direction");
      }
      if (e.direction === "DEBIT") debitSum += e.amountMinor;
      else creditSum += e.amountMinor;
    }
    if (debitSum !== creditSum) {
      throw new Error("unbalanced ledger entries");
    }
    const rows = await t
      .insert(ledgerEntries)
      .values(
        entries.map((e) => ({
          accountCode: e.accountCode,
          direction: e.direction,
          amountMinor: e.amountMinor,
          currency: e.currency,
          referenceType: reference.referenceType,
          referenceId: reference.referenceId,
        })),
      )
      .returning({ id: ledgerEntries.id });
    return rows.map((r) => r.id);
  };

  if (tx) {
    return insertAll(tx);
  }
  return db.transaction(insertAll);
}
