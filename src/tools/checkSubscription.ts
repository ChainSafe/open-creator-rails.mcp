import { z } from "zod";
import { type PublicClient, type Address } from "viem";
import { deriveSubscriberId } from "../subscriber.js";

const ASSET_ABI = [
  {
    name: "isSubscriptionActive",
    type: "function",
    inputs: [{ name: "subscriber", type: "bytes32" }],
    outputs: [{ type: "bool" }],
    stateMutability: "view",
  },
  {
    name: "getSubscription",
    type: "function",
    inputs: [{ name: "subscriber", type: "bytes32" }],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },
] as const;

export const checkSubscriptionSchema = z.object({
  assetAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).describe("Asset contract address"),
  subscriberBytes32: z.string().regex(/^0x[0-9a-fA-F]{64}$/).optional().describe("Pre-computed bytes32 subscriber ID (use this OR subscriberId+subscriberAddress)"),
  subscriberId: z.string().min(1).optional().describe("Application-defined subscriber ID string"),
  subscriberAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).optional().describe("Subscriber wallet address"),
});

export type CheckSubscriptionInput = z.infer<typeof checkSubscriptionSchema>;

export async function checkSubscription(
  input: CheckSubscriptionInput,
  publicClient: PublicClient,
): Promise<{ isActive: boolean; endTime: string; subscriberBytes32: string }> {
  const assetAddress = input.assetAddress as Address;

  if (!input.subscriberBytes32 && !(input.subscriberId && input.subscriberAddress)) {
    throw new Error("Provide either subscriberBytes32 or both subscriberId and subscriberAddress");
  }

  const subscriberBytes32 = input.subscriberBytes32
    ? (input.subscriberBytes32 as `0x${string}`)
    : deriveSubscriberId(input.subscriberId!, input.subscriberAddress as Address);

  const [isActive, endTime] = await Promise.all([
    publicClient.readContract({ address: assetAddress, abi: ASSET_ABI, functionName: "isSubscriptionActive", args: [subscriberBytes32] }),
    publicClient.readContract({ address: assetAddress, abi: ASSET_ABI, functionName: "getSubscription", args: [subscriberBytes32] }),
  ]);

  return {
    isActive: isActive as boolean,
    endTime: String(endTime),
    subscriberBytes32,
  };
}
