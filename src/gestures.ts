import { TRANSACTION_BUSY_MESSAGE } from "./app/controller.ts";
import type { TransactionId } from "./app/types.ts";

export function isTransactionBusy(error: unknown): boolean {
  return error instanceof Error && error.message === TRANSACTION_BUSY_MESSAGE;
}

/** Wait until the facade is idle, then open one transaction. Abort if the pointer was released. */
export async function admitObjectTransaction(options: {
  whenIdle: () => Promise<void>;
  stillHeld: () => boolean;
  begin: () => TransactionId;
}): Promise<boolean> {
  while (options.stillHeld()) {
    await options.whenIdle();
    if (!options.stillHeld()) return false;
    try {
      options.begin();
      return true;
    } catch (error) {
      if (!isTransactionBusy(error)) throw error;
    }
  }
  return false;
}
