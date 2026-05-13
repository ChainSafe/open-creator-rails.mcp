import { z } from "zod";
import { type PublicClient, type WalletClient, type Address } from "viem";
import { revokeSubscription } from "./revokeSubscription.js";

export const batchRevokeSchema = z.object({
  assetAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).describe("Asset contract address"),
  subscribers: z.array(z.object({
    subscriberId: z.string().min(1).describe("Application-defined subscriber ID string"),
    subscriberAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).describe("Subscriber wallet address"),
  })).min(1).describe("List of subscribers to revoke"),
});

export type BatchRevokeInput = z.infer<typeof batchRevokeSchema>;

export type BatchRevokeResult = {
  succeeded: Array<{ subscriberAddress: string; subscriberBytes32: string; txHash: string }>;
  failed: Array<{ subscriberAddress: string; error: string }>;
};

export async function batchRevoke(
  input: BatchRevokeInput,
  walletClient: WalletClient,
  publicClient: PublicClient,
): Promise<BatchRevokeResult> {
  const result: BatchRevokeResult = { succeeded: [], failed: [] };

  for (const sub of input.subscribers) {
    try {
      const { txHash, subscriberBytes32 } = await revokeSubscription(
        { assetAddress: input.assetAddress, subscriberId: sub.subscriberId, subscriberAddress: sub.subscriberAddress },
        walletClient,
        publicClient,
      );
      result.succeeded.push({ subscriberAddress: sub.subscriberAddress, subscriberBytes32, txHash });
    } catch (err) {
      result.failed.push({
        subscriberAddress: sub.subscriberAddress,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return result;
}
