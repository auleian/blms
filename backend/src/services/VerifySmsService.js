import { randomBytes, createHash } from "node:crypto";
import { LandParcel } from "../models/LandParcel.js";
import { User } from "../models/User.js";
import { VerifyAuditLog } from "../models/VerifyAuditLog.js";
import { env } from "../config/env.js";
import { getSmsGateway, normPhone } from "../sms/SmsGateway.js";
import { SmsRateLimitService } from "./SmsRateLimitService.js";

// ----------------------------------------------------- helpers

/** 6-character uppercase hex. ~16M unique combinations — collision-free at our scale. */
function generateRef() {
  return randomBytes(3).toString("hex").toUpperCase();
}

/** Peppered SHA-256 of NIN-4. Returns null when nin4 is null/empty. */
export function hashNin4(nin4) {
  if (!nin4) return null;
  const pepper = env.verifySms?.nin4Pepper ?? "";
  return "0x" + createHash("sha256").update(String(nin4) + pepper).digest("hex");
}

/** Last 4 chars (or fewer) of an arbitrary NIN string. Null-safe. */
function lastFour(nin) {
  if (!nin) return null;
  const s = String(nin);
  return s.length >= 4 ? s.slice(-4) : s;
}

// ----------------------------------------------------- query parsing

/**
 * Recognise the three VERIFY sub-keywords we support. Case-insensitive,
 * whitespace-tolerant. Returns null on unknown shapes so the dispatcher
 * can fall through to other handlers (e.g. kin AGREE/OBJECT) before
 * declaring the SMS malformed.
 *
 *   "VERIFY MINE"                → { kind: "MINE" }
 *   "VERIFY EXISTS UG/KAM/X"     → { kind: "EXISTS",         titleNumber: "UG/KAM/X" }
 *   "VERIFY UG/KAM/X 6789"       → { kind: "DUE_DILIGENCE",  titleNumber: "UG/KAM/X", nin4: "6789" }
 */
export function parseVerifyQuery(body) {
  if (typeof body !== "string") return null;
  const trimmed = body.trim();

  if (/^VERIFY\s+MINE\s*$/i.test(trimmed)) return { kind: "MINE" };

  let m = trimmed.match(/^VERIFY\s+EXISTS\s+(\S+)\s*$/i);
  if (m) return { kind: "EXISTS", titleNumber: m[1] };

  m = trimmed.match(/^VERIFY\s+(\S+)\s+(\d{4})\s*$/i);
  if (m) return { kind: "DUE_DILIGENCE", titleNumber: m[1], nin4: m[2] };

  // "VERIFY" with anything else — recognised as ours but malformed.
  if (/^VERIFY\b/i.test(trimmed)) return { kind: "MALFORMED" };

  return null;
}

// ----------------------------------------------------- reply formatters

function fmtMatch({ parcel, owner, ref }) {
  const fullName = [owner.firstName, owner.lastName]
    .filter(Boolean).join(" ").toUpperCase().trim() || "(NAME ON FILE)";
  const nin4 = lastFour(owner.nin) ?? "????";
  const district = parcel.district || "Wakiso";
  return (
    `BLMS: MATCH. Title ${parcel.titleNumber} registered to ${fullName} ` +
    `(NIN ending ${nin4}). Status: ${parcel.status}. District: ${district}. ` +
    `Compare this name to the seller's ID. Ref: ${ref}`
  );
}

function fmtNoMatch(ref) {
  // Deliberately generic — does not differentiate "title not found" vs
  // "NIN-4 wrong" to prevent attackers probing which titles exist.
  return (
    `BLMS: NO MATCH. The title number, NIN, or both are incorrect, ` +
    `or no active title exists for these details. ` +
    `Do not proceed without verifying with the seller. Ref: ${ref}`
  );
}

function fmtExists({ parcel, ref }) {
  return (
    `BLMS: EXISTS. Title ${parcel.titleNumber} is ${parcel.status} in district ` +
    `${parcel.district || "Wakiso"}. Owner details require ` +
    `VERIFY <title> <NIN-last-4>. Ref: ${ref}`
  );
}

function fmtNotFound(titleNumber, ref) {
  return `BLMS: NOT FOUND. No active title matches ${titleNumber}. Ref: ${ref}`;
}

function fmtMalformed(ref) {
  return (
    `BLMS: Unrecognised query. Try: VERIFY <title> <NIN-last-4>, ` +
    `VERIFY EXISTS <title>, or VERIFY MINE. Ref: ${ref}`
  );
}

function fmtRateLimited(ref) {
  return (
    `BLMS: Rate limit reached. Please wait an hour before trying again. ` +
    `If you believe this is wrong, contact ${env.verifySms.hotline}. Ref: ${ref}`
  );
}

function fmtMineEmpty(ref) {
  return (
    `BLMS: No titles registered to your phone number. ` +
    `If you own land, register your phone with the registry. Ref: ${ref}`
  );
}

function fmtMineList({ parcels, ref }) {
  // ≤160 chars target. Truncate to 3 titles inline; mention overflow count.
  const head = parcels.slice(0, 3)
    .map((p) => `${p.titleNumber} (${p.status})`)
    .join(", ");
  const overflow = parcels.length > 3 ? ` +${parcels.length - 3} more` : "";
  return `BLMS: ${parcels.length} title(s): ${head}${overflow}. Ref: ${ref}`;
}

function fmtOwnerLockoutAlert({ titleNumber, ref }) {
  return (
    `BLMS: WARNING. Someone tried to verify your title ${titleNumber} ` +
    `with incorrect identification ${SmsRateLimitService.TITLE_LOCKOUT_THRESHOLD} ` +
    `times in the last 24h. If this wasn't you, contact ${env.verifySms.hotline}. ` +
    `Ref: ${ref}`
  );
}

// ----------------------------------------------------- service

export const VerifySmsService = {
  parseVerifyQuery,
  hashNin4,

  /**
   * Single entry point used by the inbound SMS dispatcher. Returns the
   * reply string the gateway should send back to `from`. Always logs an
   * audit row, even for malformed queries. Returns null when `body` is
   * not a VERIFY query so the dispatcher can hand off to other handlers.
   */
  async handle({ from, body }) {
    const parsed = parseVerifyQuery(body);
    if (!parsed) return null;

    // Per-MSISDN rate limit applies to every VERIFY-shaped query —
    // including malformed ones, so a scraper cannot spam us by varying
    // the body. Logged with a fresh ref so the citizen can retry later.
    if (await SmsRateLimitService.isMsisdnRateLimited({ from })) {
      const ref = generateRef();
      await VerifyAuditLog.create({
        ref, fromMsisdn: from, query: body, verdict: "RATE_LIMITED",
      });
      return fmtRateLimited(ref);
    }

    if (parsed.kind === "MALFORMED") {
      const ref = generateRef();
      await VerifyAuditLog.create({
        ref, fromMsisdn: from, query: body, verdict: "MALFORMED",
      });
      return fmtMalformed(ref);
    }

    if (parsed.kind === "MINE") {
      return await this.handleMine({ from, body });
    }

    if (parsed.kind === "EXISTS") {
      return await this.handleExists({ from, body, titleNumber: parsed.titleNumber });
    }

    return await this.handleDueDiligence({
      from, body,
      titleNumber: parsed.titleNumber,
      nin4: parsed.nin4,
    });
  },

  async handleDueDiligence({ from, body, titleNumber, nin4 }) {
    const ref = generateRef();

    // Per-title lockout — short-circuit BEFORE running the lookup so an
    // attacker cannot tell whether the title exists.
    if (await SmsRateLimitService.isTitleLocked({ titleNumber })) {
      await VerifyAuditLog.create({
        ref, fromMsisdn: from, query: body,
        titleNumber, nin4Hash: hashNin4(nin4),
        verdict: "LOCKED",
      });
      return fmtNoMatch(ref); // same generic body — don't disclose lockout
    }

    let verdict, reply;
    const parcel = await LandParcel.findOne({ where: { titleNumber } });

    if (!parcel || parcel.status !== "MINTED") {
      verdict = "NO_MATCH";
      reply = fmtNoMatch(ref);
    } else {
      const owner = await User.findOne({ where: { walletAddress: parcel.ownerWallet } });
      const ownerNin4 = lastFour(owner?.nin);

      if (ownerNin4 && ownerNin4 === String(nin4)) {
        verdict = "MATCH";
        reply = fmtMatch({ parcel, owner, ref });
      } else {
        verdict = "NO_MATCH";
        reply = fmtNoMatch(ref);
      }
    }

    await VerifyAuditLog.create({
      ref, fromMsisdn: from, query: body,
      titleNumber, nin4Hash: hashNin4(nin4),
      verdict,
    });

    // If this NO_MATCH just crossed the lockout threshold, fire a
    // one-shot warning to the title owner. Best-effort — failures
    // logged but don't break the citizen-facing reply.
    if (verdict === "NO_MATCH") {
      try { await this.maybeAlertOwnerOfLockout({ titleNumber }); }
      catch (err) {
        // eslint-disable-next-line no-console
        console.warn(`[verify-lockout-alert] failed for ${titleNumber}:`, err?.message ?? err);
      }
    }

    return reply;
  },

  async handleExists({ from, body, titleNumber }) {
    const ref = generateRef();
    const parcel = await LandParcel.findOne({ where: { titleNumber, status: "MINTED" } });

    let verdict, reply;
    if (parcel) {
      verdict = "EXISTS";
      reply = fmtExists({ parcel, ref });
    } else {
      verdict = "NOT_FOUND";
      reply = fmtNotFound(titleNumber, ref);
    }

    await VerifyAuditLog.create({
      ref, fromMsisdn: from, query: body, titleNumber, verdict,
    });
    return reply;
  },

  async handleMine({ from, body }) {
    const ref = generateRef();
    const fromNorm = normPhone(from);

    // Look up users by normalised phone — the phone column may be stored
    // in any format, so we normalise both ends of the comparison.
    const allUsers = await User.findAll({ where: { isActive: true } });
    const matchingUsers = allUsers.filter((u) => normPhone(u.phone) === fromNorm && fromNorm);

    if (matchingUsers.length === 0) {
      await VerifyAuditLog.create({
        ref, fromMsisdn: from, query: body, verdict: "MINE_LISTED",
      });
      return fmtMineEmpty(ref);
    }

    const wallets = matchingUsers.map((u) => u.walletAddress);
    const parcels = await LandParcel.findAll({
      where: { ownerWallet: wallets, status: "MINTED" },
      order: [["created_at", "DESC"]],
    });

    await VerifyAuditLog.create({
      ref, fromMsisdn: from, query: body, verdict: "MINE_LISTED",
    });

    if (parcels.length === 0) return fmtMineEmpty(ref);
    return fmtMineList({ parcels, ref });
  },

  /**
   * If the most recent NO_MATCH on this title has just crossed the
   * lockout threshold, push a warning SMS to the registered owner.
   * No-op on subsequent NO_MATCH because subsequent queries hit the
   * locked-out short-circuit and don't reach this code path.
   */
  async maybeAlertOwnerOfLockout({ titleNumber }) {
    const count = await SmsRateLimitService.noMatchCountForTitle({ titleNumber });
    if (count !== SmsRateLimitService.TITLE_LOCKOUT_THRESHOLD) return; // not the trigger

    const parcel = await LandParcel.findOne({ where: { titleNumber } });
    if (!parcel) return;
    const owner = await User.findOne({ where: { walletAddress: parcel.ownerWallet } });
    if (!owner?.phone) {
      // eslint-disable-next-line no-console
      console.warn(`[verify-lockout-alert] owner of ${titleNumber} has no phone on file; skipping SMS`);
      return;
    }

    const ref = generateRef();
    const message = fmtOwnerLockoutAlert({ titleNumber, ref });
    await getSmsGateway().send({ to: owner.phone, message });
  },
};
