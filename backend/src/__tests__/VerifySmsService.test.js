import { resetDb } from "./setup.js";
import { User } from "../models/User.js";
import { LandParcel } from "../models/LandParcel.js";
import { VerifyAuditLog } from "../models/VerifyAuditLog.js";
import {
  VerifySmsService,
  parseVerifyQuery,
  hashNin4,
} from "../services/VerifySmsService.js";

const W_OWNER = "0xaaaa000000000000000000000000000000000001";
const W_OTHER = "0xbbbb000000000000000000000000000000000002";

const TITLE = "WKS-2024-0142";
const OWNER_NIN = "CM00000000Z6789";  // NIN-4 = "6789"
const OWNER_NIN_4 = "6789";

beforeEach(async () => {
  await resetDb();
  await User.bulkCreate([
    { walletAddress: W_OWNER, role: "LAND_OWNER",
      firstName: "NAMUGGA", lastName: "SARAH JOYCE", nin: OWNER_NIN },
    { walletAddress: W_OTHER, role: "LAND_OWNER" },
  ]);
});

async function seedMintedTitle() {
  return LandParcel.create({
    titleNumber: TITLE,
    tokenId: 1,
    status: "MINTED",
    ownerWallet: W_OWNER,
    size: 50_000,
    sizeUnit: "SQM",
    village: "Kira",
    district: "Wakiso",
  });
}

// --------------------------------------------------- parseVerifyQuery

describe("parseVerifyQuery", () => {
  test("recognises VERIFY MINE", () => {
    expect(parseVerifyQuery("VERIFY MINE")).toEqual({ kind: "MINE" });
    expect(parseVerifyQuery("  verify  mine  ")).toEqual({ kind: "MINE" });
  });

  test("recognises VERIFY EXISTS <title>", () => {
    expect(parseVerifyQuery("VERIFY EXISTS WKS-2024-0142"))
      .toEqual({ kind: "EXISTS", titleNumber: "WKS-2024-0142" });
    expect(parseVerifyQuery("verify exists wks-1"))
      .toEqual({ kind: "EXISTS", titleNumber: "wks-1" });
  });

  test("recognises VERIFY <title> <NIN-4>", () => {
    expect(parseVerifyQuery("VERIFY WKS-2024-0142 6789"))
      .toEqual({ kind: "DUE_DILIGENCE", titleNumber: "WKS-2024-0142", nin4: "6789" });
    expect(parseVerifyQuery("verify  WKS-1  1234"))
      .toEqual({ kind: "DUE_DILIGENCE", titleNumber: "WKS-1", nin4: "1234" });
  });

  test("flags VERIFY-prefixed garbage as MALFORMED rather than null", () => {
    // We want VERIFY-prefixed inputs to be claimed by us (so the
    // dispatcher sends back a help message), not silently ignored.
    expect(parseVerifyQuery("VERIFY")).toEqual({ kind: "MALFORMED" });
    expect(parseVerifyQuery("VERIFY hello")).toEqual({ kind: "MALFORMED" });
    expect(parseVerifyQuery("VERIFY WKS-1 abc")).toEqual({ kind: "MALFORMED" });
  });

  test("returns null for non-VERIFY messages so other handlers can try", () => {
    expect(parseVerifyQuery("AGREE 123456")).toBeNull();
    expect(parseVerifyQuery("hello")).toBeNull();
    expect(parseVerifyQuery("")).toBeNull();
    expect(parseVerifyQuery(null)).toBeNull();
  });
});

// --------------------------------------------------- hashNin4

describe("hashNin4", () => {
  test("is deterministic", () => {
    expect(hashNin4("6789")).toBe(hashNin4("6789"));
  });
  test("differs across NIN-4 values", () => {
    expect(hashNin4("6789")).not.toBe(hashNin4("6788"));
  });
  test("returns null for null/empty input", () => {
    expect(hashNin4(null)).toBeNull();
    expect(hashNin4("")).toBeNull();
    expect(hashNin4(undefined)).toBeNull();
  });
  test("output shape is 0x + 64 hex chars", () => {
    expect(hashNin4("6789")).toMatch(/^0x[0-9a-f]{64}$/);
  });
});

// --------------------------------------------------- handle: due diligence

describe("handle — VERIFY <title> <nin4>", () => {
  test("MATCH when title exists, status MINTED, NIN-4 matches owner", async () => {
    await seedMintedTitle();
    const reply = await VerifySmsService.handle({
      from: "+256770111222",
      body: `VERIFY ${TITLE} ${OWNER_NIN_4}`,
    });
    expect(reply).toContain("MATCH");
    expect(reply).toContain(TITLE);
    expect(reply).toContain("NAMUGGA SARAH JOYCE");
    expect(reply).toContain("ending 6789");
    expect(reply).toContain("Compare this name to the seller's ID");
    expect(reply).toMatch(/Ref: [0-9A-F]{6}/);

    const log = await VerifyAuditLog.findOne();
    expect(log.verdict).toBe("MATCH");
    expect(log.titleNumber).toBe(TITLE);
    expect(log.nin4Hash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(log.fromMsisdn).toBe("+256770111222");
  });

  test("NO_MATCH (generic refusal) when NIN-4 does not match", async () => {
    await seedMintedTitle();
    const reply = await VerifySmsService.handle({
      from: "+256770111222",
      body: `VERIFY ${TITLE} 0000`,
    });
    expect(reply).toContain("NO MATCH");
    expect(reply).toContain("incorrect");
    expect(reply).not.toContain("NAMUGGA");
    expect(reply).not.toContain("6789");

    const log = await VerifyAuditLog.findOne();
    expect(log.verdict).toBe("NO_MATCH");
    // NIN-4 is hashed in the log even on miss
    expect(log.nin4Hash).toBe(hashNin4("0000"));
  });

  test("NO_MATCH (same generic) when title does not exist", async () => {
    const reply = await VerifySmsService.handle({
      from: "+256770111222",
      body: "VERIFY DOES-NOT-EXIST 6789",
    });
    expect(reply).toContain("NO MATCH");
    // Same generic as the NIN-mismatch case — attacker cannot tell which failed.
    expect(reply).toContain("incorrect");

    const log = await VerifyAuditLog.findOne();
    expect(log.verdict).toBe("NO_MATCH");
    expect(log.titleNumber).toBe("DOES-NOT-EXIST");
  });

  test("NO_MATCH when title is DRAFT (not yet MINTED)", async () => {
    await LandParcel.create({
      titleNumber: TITLE, status: "DRAFT", ownerWallet: W_OWNER,
      size: 1, sizeUnit: "SQM",
    });
    const reply = await VerifySmsService.handle({
      from: "+256770111222", body: `VERIFY ${TITLE} ${OWNER_NIN_4}`,
    });
    expect(reply).toContain("NO MATCH");
    const log = await VerifyAuditLog.findOne();
    expect(log.verdict).toBe("NO_MATCH");
  });
});

// --------------------------------------------------- handle: exists

describe("handle — VERIFY EXISTS <title>", () => {
  test("EXISTS for a minted title, no owner info", async () => {
    await seedMintedTitle();
    const reply = await VerifySmsService.handle({
      from: "+256780000000",
      body: `VERIFY EXISTS ${TITLE}`,
    });
    expect(reply).toContain("EXISTS");
    expect(reply).toContain(TITLE);
    expect(reply).toContain("MINTED");
    expect(reply).not.toContain("NAMUGGA");
    expect(reply).not.toContain("6789");

    const log = await VerifyAuditLog.findOne();
    expect(log.verdict).toBe("EXISTS");
    expect(log.nin4Hash).toBeNull();
  });

  test("NOT_FOUND for unknown title", async () => {
    const reply = await VerifySmsService.handle({
      from: "+256780000000",
      body: "VERIFY EXISTS NEVER-WAS",
    });
    expect(reply).toContain("NOT FOUND");
    expect(reply).toContain("NEVER-WAS");
    const log = await VerifyAuditLog.findOne();
    expect(log.verdict).toBe("NOT_FOUND");
  });
});

// --------------------------------------------------- handle: VERIFY MINE

describe("handle — VERIFY MINE", () => {
  test("lists titles owned by users whose phone matches the sender's MSISDN", async () => {
    await User.update({ phone: "+256770111222" }, { where: { walletAddress: W_OWNER } });
    await seedMintedTitle();
    await LandParcel.create({
      titleNumber: "WKS-2024-0143", tokenId: 2, status: "MINTED",
      ownerWallet: W_OWNER, size: 1, sizeUnit: "SQM", district: "Wakiso",
    });

    const reply = await VerifySmsService.handle({
      from: "+256770111222", body: "VERIFY MINE",
    });
    expect(reply).toMatch(/2 title\(s\)/);
    expect(reply).toContain("WKS-2024-0142");
    expect(reply).toContain("WKS-2024-0143");

    const log = await VerifyAuditLog.findOne();
    expect(log.verdict).toBe("MINE_LISTED");
  });

  test("matches phones across local/international format variants", async () => {
    await User.update({ phone: "0770111222" }, { where: { walletAddress: W_OWNER } });
    await seedMintedTitle();
    const reply = await VerifySmsService.handle({
      from: "+256770111222", body: "VERIFY MINE",
    });
    expect(reply).toContain("WKS-2024-0142");
  });

  test("returns the empty notice when sender's phone is not on file", async () => {
    const reply = await VerifySmsService.handle({
      from: "+256780000000", body: "VERIFY MINE",
    });
    expect(reply).toContain("No titles registered");
    const log = await VerifyAuditLog.findOne();
    expect(log.verdict).toBe("MINE_LISTED");
  });

  test("truncates to 3 titles inline with overflow indicator", async () => {
    await User.update({ phone: "+256770111222" }, { where: { walletAddress: W_OWNER } });
    for (let i = 0; i < 5; i++) {
      await LandParcel.create({
        titleNumber: `T-${i}`, tokenId: i + 100, status: "MINTED",
        ownerWallet: W_OWNER, size: 1, sizeUnit: "SQM", district: "Wakiso",
      });
    }
    const reply = await VerifySmsService.handle({
      from: "+256770111222", body: "VERIFY MINE",
    });
    expect(reply).toMatch(/5 title\(s\)/);
    expect(reply).toContain("+2 more");
  });
});

describe("handle — malformed VERIFY", () => {
  test("returns help on VERIFY-prefixed garbage", async () => {
    const reply = await VerifySmsService.handle({
      from: "+256770111222", body: "VERIFY hello world",
    });
    expect(reply).toContain("Unrecognised");
    expect(reply).toContain("VERIFY <title> <NIN-last-4>");
    const log = await VerifyAuditLog.findOne();
    expect(log.verdict).toBe("MALFORMED");
  });

  test("returns null for non-VERIFY messages so the dispatcher can try other handlers", async () => {
    const reply = await VerifySmsService.handle({
      from: "+256770111222", body: "AGREE 123456",
    });
    expect(reply).toBeNull();
    expect(await VerifyAuditLog.count()).toBe(0);
  });
});

// --------------------------------------------------- audit log invariants

describe("audit log", () => {
  test("every successful invocation produces exactly one row", async () => {
    await seedMintedTitle();
    await VerifySmsService.handle({ from: "+1", body: `VERIFY ${TITLE} ${OWNER_NIN_4}` });
    await VerifySmsService.handle({ from: "+2", body: `VERIFY ${TITLE} 0000` });
    await VerifySmsService.handle({ from: "+3", body: `VERIFY EXISTS ${TITLE}` });
    await VerifySmsService.handle({ from: "+4", body: "VERIFY MINE" });
    await VerifySmsService.handle({ from: "+5", body: "VERIFY garbage" });
    expect(await VerifyAuditLog.count()).toBe(5);
  });

  test("ref codes are unique across queries", async () => {
    await seedMintedTitle();
    for (let i = 0; i < 30; i++) {
      await VerifySmsService.handle({ from: "+1", body: `VERIFY ${TITLE} 0000` });
    }
    const rows = await VerifyAuditLog.findAll();
    const refs = new Set(rows.map((r) => r.ref));
    expect(refs.size).toBe(rows.length);
  });

  test("raw NIN-4 is never persisted; only the peppered hash", async () => {
    await seedMintedTitle();
    await VerifySmsService.handle({
      from: "+1", body: `VERIFY ${TITLE} 6789`,
    });
    const log = await VerifyAuditLog.findOne();
    // The nin4 column does not exist; only nin4Hash. The raw query DOES
    // contain the digits — that's the citizen's authored input — but the
    // separate nin4Hash column is the canonical hashed form.
    expect(log.toJSON().nin4).toBeUndefined();
    expect(log.nin4Hash).toBe(hashNin4("6789"));
  });
});

// --------------------------------------------------- rate limit

describe("rate limit (per-MSISDN)", () => {
  test("blocks the 11th query within the hour from the same MSISDN", async () => {
    await seedMintedTitle();
    // Burn through the 10/hour budget — all NO_MATCH (correct title, wrong NIN)
    // but we deliberately hit *different* titles per query so the per-title
    // lockout doesn't kick in at #3 and short-circuit the test.
    for (let i = 0; i < 10; i++) {
      await LandParcel.create({
        titleNumber: `T-RL-${i}`, tokenId: 200 + i, status: "MINTED",
        ownerWallet: W_OWNER, size: 1, sizeUnit: "SQM", district: "Wakiso",
      });
      await VerifySmsService.handle({
        from: "+256770111222", body: `VERIFY T-RL-${i} 0000`,
      });
    }

    const reply = await VerifySmsService.handle({
      from: "+256770111222", body: `VERIFY ${TITLE} ${OWNER_NIN_4}`,
    });
    expect(reply).toContain("Rate limit reached");

    const last = await VerifyAuditLog.findOne({ order: [["created_at", "DESC"]] });
    expect(last.verdict).toBe("RATE_LIMITED");
  });

  test("doesn't bleed across MSISDNs", async () => {
    await seedMintedTitle();
    for (let i = 0; i < 10; i++) {
      await LandParcel.create({
        titleNumber: `T-RL-${i}`, tokenId: 300 + i, status: "MINTED",
        ownerWallet: W_OWNER, size: 1, sizeUnit: "SQM", district: "Wakiso",
      });
      await VerifySmsService.handle({
        from: "+256770111222", body: `VERIFY T-RL-${i} 0000`,
      });
    }

    // A different MSISDN can still query.
    const reply = await VerifySmsService.handle({
      from: "+256780000000", body: `VERIFY ${TITLE} ${OWNER_NIN_4}`,
    });
    expect(reply).toContain("MATCH");
  });
});

// --------------------------------------------------- per-title lockout + owner alert

describe("per-title lockout", () => {
  test("3 NO_MATCH on the same title locks it; subsequent queries get the same generic refusal", async () => {
    await seedMintedTitle();
    for (let i = 0; i < 3; i++) {
      await VerifySmsService.handle({
        from: `+25677000000${i}`, body: `VERIFY ${TITLE} 0000`,
      });
    }

    // 4th query — even with the *correct* NIN-4 — should now hit the lockout.
    const reply = await VerifySmsService.handle({
      from: "+256780000000", body: `VERIFY ${TITLE} ${OWNER_NIN_4}`,
    });
    expect(reply).toContain("NO MATCH");
    expect(reply).not.toContain("NAMUGGA");

    const last = await VerifyAuditLog.findOne({ order: [["created_at", "DESC"]] });
    expect(last.verdict).toBe("LOCKED");
  });

  test("LOCKED responses don't extend the lockout window themselves", async () => {
    await seedMintedTitle();
    // 3 NO_MATCH locks the title.
    for (let i = 0; i < 3; i++) {
      await VerifySmsService.handle({
        from: `+25677000000${i}`, body: `VERIFY ${TITLE} 0000`,
      });
    }
    // Drive 5 LOCKED rows — these should not affect future lockout decisions.
    for (let i = 0; i < 5; i++) {
      await VerifySmsService.handle({
        from: `+25678000000${i}`, body: `VERIFY ${TITLE} ${OWNER_NIN_4}`,
      });
    }

    // The NO_MATCH count should still be exactly 3.
    const noMatchCount = await VerifyAuditLog.count({
      where: { titleNumber: TITLE, verdict: "NO_MATCH" },
    });
    expect(noMatchCount).toBe(3);
  });
});

describe("owner alert on lockout trigger", () => {
  let sent;
  beforeEach(async () => {
    sent = [];
    const { setSmsGateway } = await import("../sms/SmsGateway.js");
    setSmsGateway({
      async send({ to, message }) {
        sent.push({ to, message });
        return { id: "fake", status: "delivered" };
      },
    });
  });
  afterEach(async () => {
    const { setSmsGateway } = await import("../sms/SmsGateway.js");
    setSmsGateway(null); // reset for other suites
  });

  test("fires exactly one warning SMS to the owner when the 3rd NO_MATCH lands", async () => {
    await User.update({ phone: "+256770000999" }, { where: { walletAddress: W_OWNER } });
    await seedMintedTitle();
    for (let i = 0; i < 3; i++) {
      await VerifySmsService.handle({
        from: `+25677000000${i}`, body: `VERIFY ${TITLE} 0000`,
      });
    }

    const alerts = sent.filter((s) => s.message.includes("WARNING"));
    expect(alerts).toHaveLength(1);
    expect(alerts[0].to).toBe("+256770000999");
    expect(alerts[0].message).toContain(TITLE);
    expect(alerts[0].message).toContain("3 times");
  });

  test("does not re-alert on subsequent attacks while title remains locked", async () => {
    await User.update({ phone: "+256770000999" }, { where: { walletAddress: W_OWNER } });
    await seedMintedTitle();
    // Lock the title…
    for (let i = 0; i < 3; i++) {
      await VerifySmsService.handle({
        from: `+25677000000${i}`, body: `VERIFY ${TITLE} 0000`,
      });
    }
    sent.length = 0; // clear the trigger alert
    // …then keep attacking. Each attack hits the LOCKED short-circuit before
    // the alert path; the owner shouldn't receive any further SMS.
    for (let i = 0; i < 5; i++) {
      await VerifySmsService.handle({
        from: `+25679000000${i}`, body: `VERIFY ${TITLE} 0000`,
      });
    }
    expect(sent).toHaveLength(0);
  });

  test("skips the alert silently when owner has no phone on file", async () => {
    await seedMintedTitle();
    for (let i = 0; i < 3; i++) {
      await VerifySmsService.handle({
        from: `+25677000000${i}`, body: `VERIFY ${TITLE} 0000`,
      });
    }
    expect(sent).toHaveLength(0);
  });
});
