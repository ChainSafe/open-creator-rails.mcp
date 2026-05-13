import {
  type PublicClient,
  type WalletClient,
  type Address,
  encodeAbiParameters,
  parseAbiParameters,
  keccak256,
  toHex,
} from "viem";

const ERC20_PERMIT_ABI = [
  { name: "name", type: "function", inputs: [], outputs: [{ type: "string" }], stateMutability: "view" },
  { name: "nonces", type: "function", inputs: [{ name: "owner", type: "address" }], outputs: [{ type: "uint256" }], stateMutability: "view" },
  { name: "DOMAIN_SEPARATOR", type: "function", inputs: [], outputs: [{ type: "bytes32" }], stateMutability: "view" },
] as const;

export type SignedPermit = {
  v: number;
  r: `0x${string}`;
  s: `0x${string}`;
  nonce: bigint;
  deadline: bigint;
};

/**
 * Signs an EIP-2612 permit where the operator wallet is both owner and payer.
 * Used by grant/extend tools where the operator sponsors a subscription.
 */
export async function signOperatorPermit(
  publicClient: PublicClient,
  walletClient: WalletClient,
  tokenAddress: Address,
  spender: Address,
  value: bigint,
  deadlineOffsetSeconds = 300,
): Promise<SignedPermit> {
  const account = walletClient.account;
  if (!account) throw new Error("walletClient has no account");

  const [tokenName, nonce] = await Promise.all([
    publicClient.readContract({ address: tokenAddress, abi: ERC20_PERMIT_ABI, functionName: "name" }),
    publicClient.readContract({ address: tokenAddress, abi: ERC20_PERMIT_ABI, functionName: "nonces", args: [account.address] }),
  ]);

  const chainId = await publicClient.getChainId();
  const deadline = BigInt(Math.floor(Date.now() / 1000) + deadlineOffsetSeconds);

  const domain = {
    name: tokenName,
    version: "1",
    chainId,
    verifyingContract: tokenAddress,
  };

  const types = {
    Permit: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
      { name: "value", type: "uint256" },
      { name: "nonce", type: "uint256" },
      { name: "deadline", type: "uint256" },
    ],
  };

  const message = {
    owner: account.address,
    spender,
    value,
    nonce,
    deadline,
  };

  const signature = await walletClient.signTypedData({ account, domain, types, primaryType: "Permit", message });

  const r = `0x${signature.slice(2, 66)}` as `0x${string}`;
  const s = `0x${signature.slice(66, 130)}` as `0x${string}`;
  const v = parseInt(signature.slice(130, 132), 16);

  return { v, r, s, nonce, deadline };
}
