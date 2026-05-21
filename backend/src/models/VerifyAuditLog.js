import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

// One row per inbound VERIFY SMS query. Per-query Ref code is the public
// audit handle the citizen can quote later. NIN-4 is stored only as a
// peppered hash so a DB leak doesn't expose partial PII; the raw query
// string IS stored (it carries the title number, which is public anyway,
// plus the same NIN-4 we already hash separately — necessary for forensic
// review of malformed inputs).

export const VERIFY_VERDICTS = [
  "MATCH",         // due-diligence: title found AND NIN-4 matches owner's NIN-4
  "NO_MATCH",      // due-diligence: title or NIN incorrect, or no active title (deliberately collapsed)
  "EXISTS",        // existence query: title exists (status returned)
  "NOT_FOUND",     // existence query: no active title for that number
  "MINE_LISTED",   // sender's titles enumerated (Phase 2)
  "RATE_LIMITED",  // sender hit per-MSISDN rate limit (Phase 2)
  "LOCKED",        // title is in 24h cooldown after 3 mismatches (Phase 2)
  "MALFORMED",     // body did not parse as any VERIFY sub-keyword
];

export const VerifyAuditLog = sequelize.define("VerifyAuditLog", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },

  // 6-character uppercased hex returned to the citizen in every reply.
  ref: { type: DataTypes.STRING(8), allowNull: false, unique: true },

  fromMsisdn: { type: DataTypes.STRING(20), allowNull: false },

  // Raw inbound SMS body (≤160 chars). Useful for forensic review of
  // unrecognised inputs; the citizen authored it so it isn't PII the
  // system invented.
  query: { type: DataTypes.STRING(160), allowNull: false },

  // Title number queried, when the query carries one. Null for MINE / MALFORMED.
  titleNumber: { type: DataTypes.STRING(50) },

  // sha256(nin4 + pepper) — never store raw NIN-4 partials.
  nin4Hash: { type: DataTypes.STRING(72) },

  verdict: { type: DataTypes.ENUM(...VERIFY_VERDICTS), allowNull: false },
}, {
  tableName: "verify_audit_log",
  indexes: [
    { fields: ["from_msisdn"] },
    { fields: ["title_number"] },
    { fields: ["verdict"] },
    { fields: ["created_at"] },
    // Composite for the per-title lockout query in Phase 2:
    //   COUNT(*) WHERE title_number = X AND verdict = 'NO_MATCH' AND created_at > now-24h
    { fields: ["title_number", "verdict", "created_at"] },
  ],
});
