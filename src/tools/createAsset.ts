import { z } from "zod";
import { type PublicClient, type WalletClient, type Address, toHex, stringToHex, keccak256, encodeAbiParameters, parseAbiParameters } from "viem";

const REGISTRY_ABI = [
  {
    name: "createAsset",
    type: "function",
    inputs: [
      { name: "_assetId", type: "bytes32" },
      { name: "_subscriptionPrice", type: "uint256" },
      { name: "_subscriptionDuration", type: "uint256" },
      { name: "_tokenAddress", type: "address" },
      { name: "_owner", type: "address" },
    ],
    outputs: [{ type: "address" }],
    stateMutability: "nonpayable",
  },
] as const;

export const createAssetSchema = z.object({
  assetId: z.string().min(1).describe("Human-readable asset identifier (e.g. 'my-game-asset-1')"),
  subscriptionPrice: z.string().describe("Subscription price per period in token base units (e.g. '1000000' for 1 USDC)"),
  subscriptionDuration: z.number().int().positive().describe("Subscription period length in seconds (e.g. 2592000 for 30 days)"),
  tokenAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).describe("ERC-20 token contract address used for payment"),
  owner: z.string().regex(/^0x[0-9a-fA-F]{40}$/).describe("Address that will own and manage this asset"),
});

export type CreateAssetInput = z.infer<typeof createAssetSchema>;

export async function createAsset(
  input: CreateAssetInput,
  registryAddress: Address,
  walletClient: WalletClient,
  publicClient: PublicClient,
): Promise<{ assetAddress: string; txHash: string; assetIdHash: string }> {
  const account = walletClient.account;
  if (!account) throw new Error("walletClient has no account");

  const assetIdHash = keccak256(encodeAbiParameters(parseAbiParameters("string"), [input.assetId]));

  const txHash = await walletClient.writeContract({
    address: registryAddress,
    abi: REGISTRY_ABI,
    functionName: "createAsset",
    account,
    chain: walletClient.chain ?? null,
    args: [
      assetIdHash as `0x${string}`,
      BigInt(input.subscriptionPrice),
      BigInt(input.subscriptionDuration),
      input.tokenAddress as Address,
      input.owner as Address,
    ],
  });

  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
  const assetAddress = receipt.logs[0]?.address ?? "unknown";

  return { assetAddress, txHash, assetIdHash };
}
