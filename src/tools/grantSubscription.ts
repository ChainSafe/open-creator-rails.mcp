import { z } from "zod";
import { type PublicClient, type WalletClient, type Address } from "viem";
import { deriveSubscriberId } from "../subscriber.js";
import { signOperatorPermit } from "../permit.js";

const ASSET_ABI = [
  {
    name: "subscribe",
    type: "function",
    inputs: [
      { name: "subscriber", type: "bytes32" },
      { name: "payer", type: "address" },
      { name: "spender", type: "address" },
      { name: "value", type: "uint256" },
      { name: "deadline", type: "uint256" },
      { name: "v", type: "uint8" },
      { name: "r", type: "bytes32" },
      { name: "s", type: "bytes32" },
    ],
    outputs: [{ type: "uint256" }],
    stateMutability: "nonpayable",
  },
  {
    name: "getSubscriptionPrice",
    type: "function",
    inputs: [{ name: "periods", type: "uint256" }],
    outputs: [{ type: "uint256" }],
    stateMutability: "view",
  },
  {
    name: "getTokenAddress",
    type: "function",
    inputs: [],
    outputs: [{ type: "address" }],
    stateMutability: "view",
  },
] as const;

export const grantSubscriptionSchema = z.object({
  assetAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).describe("Asset contract address"),
  subscriberId: z.string().min(1).describe("Application-defined subscriber ID string"),
  subscriberAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).describe("Subscriber wallet address"),
  periods: z.number().int().positive().default(1).describe("Number of subscription periods to grant (default: 1)"),
});

export type GrantSubscriptionInput = z.infer<typeof grantSubscriptionSchema>;

export async function grantSubscription(
  input: GrantSubscriptionInput,
  walletClient: WalletClient,
  publicClient: PublicClient,
): Promise<{ txHash: string; subscriberBytes32: string; periods: number }> {
  const account = walletClient.account;
  if (!account) throw new Error("walletClient has no account");

  const assetAddress = input.assetAddress as Address;
  const subscriberBytes32 = deriveSubscriberId(input.subscriberId, input.subscriberAddress as Address);

  const [tokenAddress, price] = await Promise.all([
    publicClient.readContract({ address: assetAddress, abi: ASSET_ABI, functionName: "getTokenAddress" }),
    publicClient.readContract({ address: assetAddress, abi: ASSET_ABI, functionName: "getSubscriptionPrice", args: [BigInt(input.periods)] }),
  ]);

  const permit = await signOperatorPermit(publicClient, walletClient, tokenAddress, assetAddress, price);

  const txHash = await walletClient.writeContract({
    address: assetAddress,
    abi: ASSET_ABI,
    functionName: "subscribe",
    account,
    chain: walletClient.chain ?? null,
    args: [
      subscriberBytes32,
      account.address,
      assetAddress,
      BigInt(input.periods),
      permit.deadline,
      permit.v,
      permit.r,
      permit.s,
    ],
  });

  await publicClient.waitForTransactionReceipt({ hash: txHash });

  return { txHash, subscriberBytes32, periods: input.periods };
}
