import { z } from "zod";
import { type PublicClient, type WalletClient } from "viem";
import { grantSubscription } from "./grantSubscription.js";

export const extendSubscriptionSchema = z.object({
  assetAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).describe("Asset contract address"),
  subscriberId: z.string().min(1).describe("Application-defined subscriber ID string"),
  subscriberAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).describe("Subscriber wallet address"),
  periods: z.number().int().positive().default(1).describe("Number of additional periods to add (default: 1)"),
});

export type ExtendSubscriptionInput = z.infer<typeof extendSubscriptionSchema>;

/**
 * Extends an existing subscription by additional periods.
 * Mechanically identical to grant — calls Asset.subscribe() with operator as payer.
 * The contract appends the new period to the existing endTime if the subscription is active.
 */
export async function extendSubscription(
  input: ExtendSubscriptionInput,
  walletClient: WalletClient,
  publicClient: PublicClient,
) {
  return grantSubscription(input, walletClient, publicClient);
}
