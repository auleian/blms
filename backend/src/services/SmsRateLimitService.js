import { Op } from "sequelize";
import { VerifyAuditLog } from "../models/VerifyAuditLog.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS  = 24 * HOUR_MS;

// Per-MSISDN limits per the locked design. Tunable via env if you ever
// need to. Numbers are intentionally generous for legitimate use (a
// thorough buyer might verify 5-10 titles in an afternoon) and tight
// enough that a scraper hits the ceiling fast.
export const HOURLY_LIMIT_PER_MSISDN = 10;
export const DAILY_LIMIT_PER_MSISDN  = 50;

// Per-title lockout: 3 NO_MATCH within 24h freezes that title. Lockout
// auto-lifts as the offending log rows age past the window.
export const TITLE_LOCKOUT_THRESHOLD = 3;
export const TITLE_LOCKOUT_WINDOW_MS = DAY_MS;

export const SmsRateLimitService = {
  HOURLY_LIMIT_PER_MSISDN,
  DAILY_LIMIT_PER_MSISDN,
  TITLE_LOCKOUT_THRESHOLD,
  TITLE_LOCKOUT_WINDOW_MS,

  /**
   * Has this sender exceeded the per-MSISDN hourly or daily limit?
   * Counts every audit log row regardless of verdict — a scraper that
   * gets all NO_MATCH still consumes the budget, which is what we want.
   */
  async isMsisdnRateLimited({ from }) {
    if (!from) return false;
    const now = Date.now();
    const since1h  = new Date(now - HOUR_MS);
    const since24h = new Date(now - DAY_MS);

    const [hourly, daily] = await Promise.all([
      VerifyAuditLog.count({
        where: { fromMsisdn: from, createdAt: { [Op.gt]: since1h } },
      }),
      VerifyAuditLog.count({
        where: { fromMsisdn: from, createdAt: { [Op.gt]: since24h } },
      }),
    ]);

    return hourly >= HOURLY_LIMIT_PER_MSISDN
        || daily  >= DAILY_LIMIT_PER_MSISDN;
  },

  /**
   * Is the title currently in lockout (≥ N mismatches in the window)?
   * Counts only NO_MATCH; LOCKED-verdict rows are responses *to* a locked
   * state and don't extend it.
   */
  async isTitleLocked({ titleNumber }) {
    if (!titleNumber) return false;
    const since = new Date(Date.now() - TITLE_LOCKOUT_WINDOW_MS);
    const count = await VerifyAuditLog.count({
      where: {
        titleNumber,
        verdict: "NO_MATCH",
        createdAt: { [Op.gt]: since },
      },
    });
    return count >= TITLE_LOCKOUT_THRESHOLD;
  },

  /**
   * Returns the current NO_MATCH count for a title in the lockout window.
   * Used after recording a NO_MATCH to detect the exact transition that
   * crossed the threshold (count === TITLE_LOCKOUT_THRESHOLD), so we can
   * fire the owner-alert SMS exactly once per attack episode.
   */
  async noMatchCountForTitle({ titleNumber }) {
    if (!titleNumber) return 0;
    const since = new Date(Date.now() - TITLE_LOCKOUT_WINDOW_MS);
    return VerifyAuditLog.count({
      where: {
        titleNumber,
        verdict: "NO_MATCH",
        createdAt: { [Op.gt]: since },
      },
    });
  },
};
