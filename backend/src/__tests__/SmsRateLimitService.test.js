import { resetDb } from "./setup.js";
import { VerifyAuditLog } from "../models/VerifyAuditLog.js";
import {
  SmsRateLimitService,
  HOURLY_LIMIT_PER_MSISDN,
  DAILY_LIMIT_PER_MSISDN,
  TITLE_LOCKOUT_THRESHOLD,
} from "../services/SmsRateLimitService.js";

const FROM = "+256770111222";
const TITLE = "WKS-2024-0142";

beforeEach(async () => { await resetDb(); });

/** Insert N audit rows with timestamps offset back by `ageMs` ms. */
async function seedRows({ count, fromMsisdn = FROM, titleNumber = null, verdict = "NO_MATCH", ageMs = 0 }) {
  const stamp = new Date(Date.now() - ageMs);
  const rows = [];
  for (let i = 0; i < count; i++) {
    rows.push({
      ref: Math.random().toString(16).slice(2, 8).toUpperCase().padStart(6, "0"),
      fromMsisdn, query: `seed-${i}`,
      titleNumber, verdict,
      createdAt: stamp, updatedAt: stamp,
    });
  }
  await VerifyAuditLog.bulkCreate(rows, { silent: true });
}

// --------------------------------------------------- isMsisdnRateLimited

describe("isMsisdnRateLimited", () => {
  test("not limited at zero or low query counts", async () => {
    expect(await SmsRateLimitService.isMsisdnRateLimited({ from: FROM })).toBe(false);
    await seedRows({ count: HOURLY_LIMIT_PER_MSISDN - 1 });
    expect(await SmsRateLimitService.isMsisdnRateLimited({ from: FROM })).toBe(false);
  });

  test("limited at the hourly threshold", async () => {
    await seedRows({ count: HOURLY_LIMIT_PER_MSISDN });
    expect(await SmsRateLimitService.isMsisdnRateLimited({ from: FROM })).toBe(true);
  });

  test("limit applies per-MSISDN — other senders unaffected", async () => {
    await seedRows({ count: HOURLY_LIMIT_PER_MSISDN, fromMsisdn: FROM });
    expect(await SmsRateLimitService.isMsisdnRateLimited({ from: "+256780000000" })).toBe(false);
  });

  test("logs older than 1h don't count toward hourly limit", async () => {
    await seedRows({ count: HOURLY_LIMIT_PER_MSISDN, ageMs: 2 * 60 * 60 * 1000 });
    expect(await SmsRateLimitService.isMsisdnRateLimited({ from: FROM })).toBe(false);
  });

  test("limited at the daily threshold even when hourly count is below", async () => {
    // Spread DAILY_LIMIT rows across the last 24h, making sure hourly is below.
    // 50 rows aged 4h still all count toward daily; hourly count = 0.
    await seedRows({ count: DAILY_LIMIT_PER_MSISDN, ageMs: 4 * 60 * 60 * 1000 });
    expect(await SmsRateLimitService.isMsisdnRateLimited({ from: FROM })).toBe(true);
  });

  test("returns false for empty `from`", async () => {
    expect(await SmsRateLimitService.isMsisdnRateLimited({ from: "" })).toBe(false);
  });
});

// --------------------------------------------------- isTitleLocked

describe("isTitleLocked", () => {
  test("not locked under threshold", async () => {
    await seedRows({
      count: TITLE_LOCKOUT_THRESHOLD - 1,
      titleNumber: TITLE, verdict: "NO_MATCH",
    });
    expect(await SmsRateLimitService.isTitleLocked({ titleNumber: TITLE })).toBe(false);
  });

  test("locked at exactly threshold", async () => {
    await seedRows({
      count: TITLE_LOCKOUT_THRESHOLD,
      titleNumber: TITLE, verdict: "NO_MATCH",
    });
    expect(await SmsRateLimitService.isTitleLocked({ titleNumber: TITLE })).toBe(true);
  });

  test("LOCKED-verdict rows do not extend the lockout", async () => {
    // 100 LOCKED rows (already-suppressed queries) — alone should not lock
    // a fresh title. Only NO_MATCH counts.
    await seedRows({ count: 100, titleNumber: TITLE, verdict: "LOCKED" });
    expect(await SmsRateLimitService.isTitleLocked({ titleNumber: TITLE })).toBe(false);
  });

  test("locked state per-title — others unaffected", async () => {
    await seedRows({ count: TITLE_LOCKOUT_THRESHOLD, titleNumber: TITLE });
    expect(await SmsRateLimitService.isTitleLocked({ titleNumber: "OTHER-TITLE" })).toBe(false);
  });

  test("rows older than 24h drop out of the lockout window", async () => {
    await seedRows({
      count: TITLE_LOCKOUT_THRESHOLD,
      titleNumber: TITLE, verdict: "NO_MATCH",
      ageMs: 25 * 60 * 60 * 1000,
    });
    expect(await SmsRateLimitService.isTitleLocked({ titleNumber: TITLE })).toBe(false);
  });

  test("returns false for null/empty title", async () => {
    expect(await SmsRateLimitService.isTitleLocked({ titleNumber: null })).toBe(false);
    expect(await SmsRateLimitService.isTitleLocked({ titleNumber: "" })).toBe(false);
  });
});

// --------------------------------------------------- noMatchCountForTitle

describe("noMatchCountForTitle", () => {
  test("counts only fresh NO_MATCH rows on the title", async () => {
    await seedRows({ count: 2, titleNumber: TITLE, verdict: "NO_MATCH" });
    await seedRows({ count: 5, titleNumber: TITLE, verdict: "LOCKED" });
    await seedRows({ count: 3, titleNumber: "OTHER", verdict: "NO_MATCH" });
    await seedRows({
      count: 10, titleNumber: TITLE, verdict: "NO_MATCH",
      ageMs: 25 * 60 * 60 * 1000,
    });
    expect(await SmsRateLimitService.noMatchCountForTitle({ titleNumber: TITLE })).toBe(2);
  });

  test("returns 0 for null/empty title", async () => {
    expect(await SmsRateLimitService.noMatchCountForTitle({ titleNumber: null })).toBe(0);
  });
});
