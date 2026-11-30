import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Live mode must be on BEFORE the payment module is imported (it reads the flag at import time).
const mocks = vi.hoisted(() => {
  process.env.ENABLE_LIVE_CELO_TX = "true";
  return { verify: vi.fn(), settle: vi.fn() };
});

vi.mock("@x402/core/server", () => ({
  HTTPFacilitatorClient: class {
    verify = mocks.verify;
    settle = mocks.settle;
  },
}));

import { buildCeloPaymentRequest, settleCeloPayment } from "./services/x402";

// Throwaway test keys (never used on-chain). Address of 0x11...11 is the PayTo below.
const BUYER_KEY = `0x${"22".repeat(32)}`;
const PAYTO_KEY = `0x${"11".repeat(32)}`;
const PAYTO_ADDRESS = "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A";

const saved = { ...process.env };

beforeEach(() => {
  mocks.verify.mockReset();
  mocks.settle.mockReset();
  process.env.X402_BUYER_PRIVATE_KEY = BUYER_KEY;
  process.env.X402_PAYTO_ADDRESS = PAYTO_ADDRESS;
  process.env.X402_MAX_AMOUNT_USDC = "0.05";
  delete process.env.AGENT_PRIVATE_KEY;
  delete process.env.SELF_AGENT_PRIVATE_KEY;
});

afterAll(() => {
  for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
  Object.assign(process.env, saved);
});

describe("x402 live settlement safety (Phase 10)", () => {
  it("settles a valid $0.02 payment once and records the on-chain hash", async () => {
    mocks.verify.mockResolvedValue({ isValid: true });
    mocks.settle.mockResolvedValue({ success: true, transaction: "0xabc123" });

    const receipt = await settleCeloPayment("plan-1", buildCeloPaymentRequest("plan-1"));

    expect(receipt.status).toBe("settled");
    expect(receipt.provider).toBe("x402");
    expect(receipt.liveTransaction).toBe(true);
    expect(receipt.transactionHash).toBe("0xabc123");
    expect(mocks.settle).toHaveBeenCalledTimes(1);
  });

  it("refuses an over-cap payment before contacting the facilitator", async () => {
    const receipt = await settleCeloPayment("plan-2", buildCeloPaymentRequest("plan-2", 6)); // $0.06 > $0.05 cap

    expect(receipt.status).toBe("failed");
    expect(receipt.failureCode).toBe("x402_spending_cap_exceeded");
    expect(receipt.liveTransaction).toBe(false);
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.settle).not.toHaveBeenCalled();
  });

  it("refuses to pay when the buyer wallet is the PayTo wallet", async () => {
    process.env.X402_BUYER_PRIVATE_KEY = PAYTO_KEY;

    const receipt = await settleCeloPayment("plan-3", buildCeloPaymentRequest("plan-3"));

    expect(receipt.status).toBe("failed");
    expect(receipt.failureCode).toBe("x402_buyer_equals_payto");
    expect(mocks.settle).not.toHaveBeenCalled();
  });

  it("fails safely when no buyer key is configured", async () => {
    delete process.env.X402_BUYER_PRIVATE_KEY;

    const receipt = await settleCeloPayment("plan-4", buildCeloPaymentRequest("plan-4"));

    expect(receipt.status).toBe("failed");
    expect(receipt.failureCode).toBe("x402_buyer_key_missing");
    expect(mocks.settle).not.toHaveBeenCalled();
  });

  it("fails safely when the PayTo address is not configured", async () => {
    delete process.env.X402_PAYTO_ADDRESS;

    const receipt = await settleCeloPayment("plan-5", buildCeloPaymentRequest("plan-5"));

    expect(receipt.status).toBe("failed");
    expect(receipt.failureCode).toBe("x402_payto_invalid");
    expect(mocks.settle).not.toHaveBeenCalled();
  });

  it("does not settle when the facilitator rejects verification", async () => {
    mocks.verify.mockResolvedValue({ isValid: false });

    const receipt = await settleCeloPayment("plan-6", buildCeloPaymentRequest("plan-6"));

    expect(receipt.status).toBe("failed");
    expect(receipt.failureCode).toBe("x402_verification_rejected");
    expect(mocks.settle).not.toHaveBeenCalled();
  });

  it("reports a clean failure when settlement is rejected", async () => {
    mocks.verify.mockResolvedValue({ isValid: true });
    mocks.settle.mockResolvedValue({ success: false });

    const receipt = await settleCeloPayment("plan-7", buildCeloPaymentRequest("plan-7"));

    expect(receipt.status).toBe("failed");
    expect(receipt.failureCode).toBe("x402_settlement_rejected");
    expect(receipt.liveTransaction).toBe(false);
    expect(receipt.transactionHash).toBeNull();
  });

  it("marks an indeterminate settlement uncertain and never retries automatically", async () => {
    mocks.verify.mockResolvedValue({ isValid: true });
    mocks.settle.mockRejectedValue(new Error("network timeout"));

    const receipt = await settleCeloPayment("plan-8", buildCeloPaymentRequest("plan-8"));

    expect(receipt.status).toBe("uncertain");
    expect(receipt.failureCode).toBe("x402_settlement_uncertain");
    expect(receipt.transactionHash).toBeNull();
    expect(mocks.settle).toHaveBeenCalledTimes(1);
  });
});