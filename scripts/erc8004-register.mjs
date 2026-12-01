// LIVE TRANSACTION - this script SENDS a real transaction on Celo mainnet.
// It registers PlanPal in the ERC-8004 Identity Registry (the same
// transaction you reviewed with erc8004-simulate.mjs).
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import {
  createPublicClient,
  createWalletClient,
  http,
  concat,
  encodeFunctionData,
  formatEther,
  parseEventLogs,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { celo } from "viem/chains";
import { toDataSuffix, verifyTx } from "@celo/attribution-tags";

const REGISTRY = "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432";
const AGENT_URI = "https://planpal-self.vercel.app/agent.json";
const TAG = "celo_e667c914009d";
const RPC = "https://forno.celo.org";

const abi = [
  {
    type: "function",
    name: "register",
    stateMutability: "nonpayable",
    inputs: [{ name: "agentURI", type: "string" }],
    outputs: [{ name: "agentId", type: "uint256" }],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "owner", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "event",
    name: "Registered",
    inputs: [
      { name: "agentId", type: "uint256", indexed: true },
      { name: "agentURI", type: "string" },
      { name: "owner", type: "address", indexed: true },
    ],
  },
];

// Read the key from .env (it is never printed).
const line = readFileSync(".env", "utf8")
  .split(/\r?\n/)
  .find((l) => l.startsWith("AGENT_PRIVATE_KEY="));
const raw = line.slice("AGENT_PRIVATE_KEY=".length).trim().replace(/^"|"$/g, "");
const account = privateKeyToAccount(raw.startsWith("0x") ? raw : `0x${raw}`);

const data = concat([
  encodeFunctionData({ abi, functionName: "register", args: [AGENT_URI] }),
  toDataSuffix(TAG),
]);

const publicClient = createPublicClient({ chain: celo, transport: http(RPC) });
const walletClient = createWalletClient({ account, chain: celo, transport: http(RPC) });

// Safety checks before anything is sent.
const chainId = await publicClient.getChainId();
if (chainId !== 42220) throw new Error(`Wrong chain: ${chainId}`);

const existing = await publicClient.readContract({
  address: REGISTRY,
  abi,
  functionName: "balanceOf",
  args: [account.address],
});
if (existing > 0n) {
  console.log(`STOP: this wallet already owns ${existing} agent identit${existing === 1n ? "y" : "ies"} in this registry.`);
  console.log("Not sending again, to avoid registering twice. Tell Claude what you see.");
  process.exit(1);
}

const balance = await publicClient.getBalance({ address: account.address });
const gas = await publicClient.estimateGas({ account: account.address, to: REGISTRY, data });
const gasPrice = await publicClient.getGasPrice();
const maxFee = gas * gasPrice;

console.log("=== ABOUT TO SEND A REAL TRANSACTION ===");
console.log("From (owner):  ", account.address);
console.log("To (registry): ", REGISTRY);
console.log("agentURI:      ", AGENT_URI);
console.log("Attribution:   ", TAG);
console.log("Balance:       ", formatEther(balance), "CELO");
console.log("Estimated fee: ", formatEther(maxFee), "CELO");
console.log("");

const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question('Type REGISTER (all capitals) to send, anything else to cancel: ');
rl.close();
if (answer.trim() !== "REGISTER") {
  console.log("Cancelled. Nothing was sent.");
  process.exit(0);
}

console.log("Sending...");
const hash = await walletClient.sendTransaction({
  to: REGISTRY,
  data,
  gas: (gas * 12n) / 10n, // 20% safety margin on the estimate
});
console.log("Transaction hash:", hash);
console.log("Waiting for confirmation...");

const receipt = await publicClient.waitForTransactionReceipt({ hash });
console.log("Status:          ", receipt.status);
console.log("Block number:    ", receipt.blockNumber.toString());
console.log("Gas used:        ", receipt.gasUsed.toString());
console.log("CELO fee paid:   ", formatEther(receipt.gasUsed * receipt.effectiveGasPrice));

if (receipt.status !== "success") {
  console.log("The transaction FAILED on-chain. Tell Claude. Do not retry yet.");
  process.exit(1);
}

const [registered] = parseEventLogs({ abi, eventName: "Registered", logs: receipt.logs });
const agentId = registered?.args.agentId;
console.log("");
console.log("ERC-8004 agent ID (from Registered event):", agentId?.toString());
console.log("Owner (from event):", registered?.args.owner);
console.log("Registry:          ", REGISTRY);

let attribution = null;
try {
  attribution = await verifyTx({ client: publicClient, hash });
  console.log("Attribution check: ", JSON.stringify(attribution));
} catch (e) {
  console.log("Attribution check failed to run:", e.message);
}

console.log("CeloScan:           https://celoscan.io/tx/" + hash);

// Save public details (no secrets) for the next steps and for submission evidence.
writeFileSync(
  "erc8004-registration-result.json",
  JSON.stringify(
    {
      transactionHash: hash,
      blockNumber: receipt.blockNumber.toString(),
      agentId: agentId?.toString(),
      agentRegistry: `eip155:42220:${REGISTRY}`,
      owner: registered?.args.owner,
      gasUsed: receipt.gasUsed.toString(),
      feeCELO: formatEther(receipt.gasUsed * receipt.effectiveGasPrice),
      attribution,
    },
    null,
    2,
  ),
);
console.log("Saved details to erc8004-registration-result.json");