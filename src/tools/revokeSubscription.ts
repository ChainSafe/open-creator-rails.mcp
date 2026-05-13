import { z } from "zod";
import { type PublicClient, type WalletClient, type Address } from "viem";
import { deriveSubscriberId } from "../subscriber.js";

const ASSET_ABI = [
  {
    name: "revokeSubscription",
    type: "function",
    inputs: [{ name: "subscriber", type: "bytes32" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
] as const;

export const revokeSubscriptionSchema = z.object({
  assetAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).describe("Asset contract address"),
  subscriberId: z.string().min(1).describe("Application-defined subscriber ID string"),
  subscriberAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).describe("Subscriber wallet address"),
});

export type RevokeSubscriptionInput = z.infer<typeof revokeSubscriptionSchema>;

export async function revokeSubscription(
  input: RevokeSubscriptionInput,
  walletClient: WalletClient,
  publicClient: PublicClient,
): Promise<{ txHash: string; subscriberBytes32: string }> {
  const account = walletClient.account;
  if (!account) throw new Error("walletClient has no account");

  const subscriberBytes32 = deriveSubscriberId(input.subscriberId, input.subscriberAddress as Address);

  const txHash = await walletClient.writeContract({
    address: input.assetAddress as Address,
    abi: ASSET_ABI,
    functionName: "revokeSubscription",
    account,
    chain: walletClient.chain ?? null,
    args: [subscriberBytes32],
  });

  await publicClient.waitForTransactionReceipt({ hash: txHash });

  return { txHash, subscriberBytes32 };
}
