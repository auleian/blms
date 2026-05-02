import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

// Status values match the on-chain Status enum (string form). Order is
// significant — earlier values are earlier funnel steps.
export const TX_STATUS = [
  "INITIATED",
  "BUYER_APPROVED",
  "COMPLIANCE_PASSED",
  "KIN_QUORUM_MET",
  "OWNER_CONFIRMED",
  "COMMITTED",
  "CANCELLED",
];

// Off-chain mirror of TransferContract state.
export const Transaction = sequelize.define("Transaction", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  transferId: { type: DataTypes.BIGINT, allowNull: false, unique: true },
  tokenId: { type: DataTypes.BIGINT, allowNull: false },

  sellerWallet: { type: DataTypes.STRING(42), allowNull: false },
  buyerWallet: { type: DataTypes.STRING(42), allowNull: false },
  priceWei: { type: DataTypes.DECIMAL(40, 0), defaultValue: "0" },

  status: { type: DataTypes.ENUM(...TX_STATUS), defaultValue: "INITIATED" },

  // Per-step flags (mirror chain bools).
  buyerApproved:    { type: DataTypes.BOOLEAN, defaultValue: false },
  compliancePassed: { type: DataTypes.BOOLEAN, defaultValue: false },
  kinQuorumMet:     { type: DataTypes.BOOLEAN, defaultValue: false },
  ownerConfirmed:   { type: DataTypes.BOOLEAN, defaultValue: false },

  // Audit trail of which official did which step.
  complianceOfficer:  { type: DataTypes.STRING(42) },
  committingOfficer:  { type: DataTypes.STRING(42) },

  // Cryptographic anchors.
  lockHash:        { type: DataTypes.STRING(66) },
  kinReceiptsRoot: { type: DataTypes.STRING(66) },

  // Tx hashes for each step + timestamps.
  initiatedTxHash:        { type: DataTypes.STRING(66) },
  buyerApprovedTxHash:    { type: DataTypes.STRING(66) },
  compliancePassedTxHash: { type: DataTypes.STRING(66) },
  kinQuorumTxHash:        { type: DataTypes.STRING(66) },
  ownerConfirmedTxHash:   { type: DataTypes.STRING(66) },
  committedTxHash:        { type: DataTypes.STRING(66) },

  initiatedAt: { type: DataTypes.DATE },
  committedAt: { type: DataTypes.DATE },
}, {
  tableName: "transactions",
  indexes: [
    { fields: ["transfer_id"] },
    { fields: ["token_id"] },
    { fields: ["seller_wallet"] },
    { fields: ["buyer_wallet"] },
    { fields: ["status"] },
  ],
});
