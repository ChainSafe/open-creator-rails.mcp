import { z } from "zod";
import { type PublicClient, type WalletClient, type Address } from "viem";
import { deriveSubscriberId } from "../subscriber.js";

const REGISTRY_ABI = [
  {
    name: "claimRegistryFee",
    type: "function",
    inputs: [
      { name: "_assetId", type: "bytes32" },
      { name: "_subscribers", type: "bytes32[]" },
    ],
    outputs: [{ name: "totalClaimedAmount", type: "uint256" }],
    stateMutability: "nonpayable",
  },
] as const;

export const claimFeesBatchSchema = z.object({
  assetIdHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/).describe("Asset ID hash (bytes32) as stored in the registry"),
  subscribers: z.array(z.object({
    subscriberId: z.string().min(1),
    subscriberAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
  })).min(1).describe("Subscribers to claim registry fees for"),
});

export type ClaimFeesBatchInput = z.infer<typeof claimFeesBatchSchema>;

export async function claimFeesBatch(
  input: ClaimFeesBatchInput,
  registryAddress: Address,
  walletClient: WalletClient,
  publicClient: PublicClient,
): Promise<{ txHash: string; subscriberCount: number }> {
  const account = walletClient.account;
  if (!account) throw new Error("walletClient has no account");

  const subscriberBytes32s = input.subscribers.map((s) =>
    deriveSubscriberId(s.subscriberId, s.subscriberAddress as Address)
  );

  const txHash = await walletClient.writeContract({
    address: registryAddress,
    abi: REGISTRY_ABI,
    functionName: "claimRegistryFee",
    account,
    chain: walletClient.chain ?? null,
    args: [input.assetIdHash as `0x${string}`, subscriberBytes32s],
  });

  await publicClient.waitForTransactionReceipt({ hash: txHash });

  return { txHash, subscriberCount: input.subscribers.length };
}
