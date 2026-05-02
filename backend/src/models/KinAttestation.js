import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const VOTE_STATUS = ["PENDING", "AGREED", "OBJECTED", "EXPIRED"];

// One row per (transfer, kin). Created in bulk when openVoting is called.
// The OTP we send to the kin is stored here for validation when their
// SMS reply comes back. The receiptHash is the per-kin commitment that
// becomes part of the on-chain receiptsRoot at tally time.
export const KinAttestation = sequelize.define("KinAttestation", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },

  transferId: { type: DataTypes.BIGINT, allowNull: false },
  kinId:      { type: DataTypes.UUID,   allowNull: false },

  // Denormalised so queries by owner are fast and so we can show
  // "votes for transfer X" without joining through Kin.
  ownerWallet: { type: DataTypes.STRING(42), allowNull: false },
  kinNIN:      { type: DataTypes.STRING(20), allowNull: false },
  kinFullName: { type: DataTypes.STRING(120), allowNull: false },
  kinPhone:    { type: DataTypes.STRING(20), allowNull: false },

  otp:         { type: DataTypes.STRING(12), allowNull: false },

  vote:    { type: DataTypes.ENUM(...VOTE_STATUS), defaultValue: "PENDING" },
  votedAt: { type: DataTypes.DATE },

  // Audit-trail commitment. Filled at tally time:
  //   keccak256(abi.encode(transferId, kinNIN, vote, otp))
  // Anyone with the kin's claimed reply + OTP can verify against this.
  receiptHash: { type: DataTypes.STRING(66) },

  expiresAt: { type: DataTypes.DATE },
}, {
  tableName: "kin_attestations",
  indexes: [
    { fields: ["transfer_id"] },
    { fields: ["kin_id"] },
    { fields: ["owner_wallet"] },
    { unique: true, fields: ["transfer_id", "kin_id"] },
    { fields: ["vote"] },
  ],
});
