import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  info: null as null | Record<string, unknown>,
  throwOnInfo: false,
  verify: vi.fn(),
}));

vi.mock("@selfxyz/agent-sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@selfxyz/agent-sdk")>();
  return {
    ...actual,
    SelfAgent: class {
      address = "0x6170873349c100A2C23f9C51383a6aA7b16Aa17C";
      async getInfo() {
        if (sdk.throwOnInfo) throw new Error("rpc down");
        return sdk.info;
      }
    },
    SelfAgentVerifier: {
      create() {
        const builder: Record<string, unknown> = {};
        for (const name of ["network", "rpc", "requireSelfProvider", "sybilLimit", "replayProtection", "maxAge"]) {
          builder[name] = () => builder;
        }
        builder.build = () => ({ verify: sdk.verify });
        return builder;
      },
    },
  };
});

import { createPlan } from "./services/planpal";
import { verifySelfAgentRequest } from "./services/agent-policy";

const saved = { ...process.env };
const input = { mission: "date_night" as const, location: "Lagos", dateTime: "Saturday 18:30", budgetCents: 6000, vibe: "Relaxed & memorable" };
const nowSeconds = () => Math.floor(Date.now() / 1000);

beforeEach(() => {
  sdk.info = null;
  sdk.throwOnInfo = false;
  sdk.verify.mockReset();
  delete process.env.DATABASE_URL;
  process.env.ENABLE_LIVE_CELO_TX = "false";
  process.env.PLANPAL_AGENT_POLICY_MODE = "self";
  process.env.AGENT_PRIVATE_KEY = `0x${"22".repeat(32)}`;
});

afterAll(() => {
  for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
  Object.assign(process.env, saved);
});

describe("Self Agent ID policy (Phase 10)", () => {
  it("accepts a registered agent with a fresh proof", async () => {
    sdk.info = { agentId: 215n, proofExpiresAt: BigInt(nowSeconds() + 86_400), isVerified: true, hasHumanProof: true };
    const result = await verifySelfAgentRequest();
    expect(result.status).toBe("verified");
    expect(result.premiumEligible).toBe(true);
    expect(result.agentId).toBe("215");
    expect(result.source).toBe("self_agent_id");
  });

  it("rejects a stale Self proof and limits the plan with no payment", async () => {
    sdk.info = { agentId: 215n, proofExpiresAt: BigInt(nowSeconds() - 3_600), isVerified: false, hasHumanProof: true };
    const result = await verifySelfAgentRequest();
    expect(result.status).toBe("stale");
    expect(result.premiumEligible).toBe(false);
    expect(result.failureCode).toBe("self_proof_stale");

    const plan = await createPlan(input);
    expect(plan.status).toBe("limited");
    expect(plan.payment.status).toBe("skipped");
    expect(plan.payment.transactionHash).toBeNull();
  });

  it("rejects an agent that is registered without a human proof", async () => {
    sdk.info = { agentId: 215n, proofExpiresAt: 0n, isVerified: false, hasHumanProof: false };
    const result = await verifySelfAgentRequest();
    expect(result.premiumEligible).toBe(false);
    expect(result.status).toBe("unverified");
    expect(result.failureCode).toBe("self_proof_missing");
  });

  it("fails closed when the agent key is missing", async () => {
    delete process.env.AGENT_PRIVATE_KEY;
    delete process.env.SELF_AGENT_PRIVATE_KEY;
    const result = await verifySelfAgentRequest();
    expect(result.status).toBe("missing");
    expect(result.premiumEligible).toBe(false);
    expect(result.failureCode).toBe("self_agent_key_missing");

    const plan = await createPlan(input);
    expect(plan.status).toBe("limited");
    expect(plan.payment.status).toBe("skipped");
  });

  it("fails closed when the registry cannot be read", async () => {
    sdk.throwOnInfo = true;
    const result = await verifySelfAgentRequest();
    expect(result.premiumEligible).toBe(false);
    expect(result.failureCode).toBe("self_registry_unavailable");
  });

  it("rejects a signed request that fails verification", async () => {
    sdk.verify.mockResolvedValue({ valid: false, agentId: 0n, agentAddress: "0xabc", proofExpiresAt: null });
    const result = await verifySelfAgentRequest({
      method: "POST",
      url: "/api/trpc/plans.create",
      headers: { "x-self-agent-signature": "0xbad", "x-self-agent-timestamp": String(Date.now()) },
    });
    expect(result.premiumEligible).toBe(false);
    expect(result.failureCode).toBe("self_signed_request_rejected");
  });

  it("fails closed when signed-request verification throws", async () => {
    sdk.verify.mockRejectedValue(new Error("verifier crashed"));
    const result = await verifySelfAgentRequest({
      method: "POST",
      url: "/api/trpc/plans.create",
      headers: { "x-self-agent-signature": "0xbad", "x-self-agent-timestamp": String(Date.now()) },
    });
    expect(result.premiumEligible).toBe(false);
    expect(result.failureCode).toBe("self_verifier_error");
  });

  it("never trusts a client-supplied status when no signed headers are present", async () => {
    sdk.info = { agentId: 0n, proofExpiresAt: 0n, isVerified: false, hasHumanProof: false };
    const result = await verifySelfAgentRequest({ method: "POST", url: "/x", headers: { "x-planpal-agent-status": "verified" } });
    expect(result.premiumEligible).toBe(false);
  });
});

describe("demo policy states (Phase 10)", () => {
  for (const status of ["unverified", "missing", "stale"] as const) {
    it(`limits a ${status} demo agent and skips premium payment`, async () => {
      process.env.PLANPAL_AGENT_POLICY_MODE = "demo";
      process.env.PLANPAL_DEMO_AGENT_STATUS = status;
      const plan = await createPlan(input);
      expect(plan.status).toBe("limited");
      expect(plan.agent.premiumEligible).toBe(false);
      expect(plan.items).toHaveLength(1);
      expect(plan.payment.status).toBe("skipped");
      expect(plan.payment.transactionHash).toBeNull();
    });
  }
});