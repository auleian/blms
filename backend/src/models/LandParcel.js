import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

export const SIZE_UNITS = ["SQM", "HECTARES", "ACRES"];
export const PARCEL_STATUS = ["DRAFT", "REJECTED", "MINTED"];
// Tenure / application route the owner is applying under.
export const APPLICATION_TYPES = ["FREEHOLD", "LEASEHOLD", "CONVERSION"];

// Off-chain mirror of an on-chain Title NFT. Lets us index/search without
// hammering the chain. The chain remains the source of truth for ownership.
// During Sprint 2 the row is created in DRAFT state when an owner submits an
// application; it transitions to MINTED once a gov official mints the NFT
// from their MetaMask. tokenId is null until minting completes.
export const LandParcel = sequelize.define("LandParcel", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  titleNumber: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  tokenId: { type: DataTypes.BIGINT, allowNull: true, unique: true },
  status: { type: DataTypes.ENUM(...PARCEL_STATUS), allowNull: false, defaultValue: "DRAFT" },
  // Null for sub-parcels minted via subdivision (they inherit, not apply).
  applicationType: { type: DataTypes.ENUM(...APPLICATION_TYPES), allowNull: true },

  ownerWallet: {
    type: DataTypes.STRING(42),
    allowNull: false,
    set(v) { this.setDataValue("ownerWallet", String(v).toLowerCase()); },
  },

  size: { type: DataTypes.DECIMAL(20, 4), allowNull: false },
  sizeUnit: { type: DataTypes.ENUM(...SIZE_UNITS), allowNull: false, defaultValue: "SQM" },

  latitude: { type: DataTypes.DECIMAL(12, 6) },
  longitude: { type: DataTypes.DECIMAL(12, 6) },
  altitude: { type: DataTypes.DECIMAL(10, 2) },

  village: { type: DataTypes.STRING(100) },
  parish: { type: DataTypes.STRING(100) },
  subcounty: { type: DataTypes.STRING(100) },
  county: { type: DataTypes.STRING(100) },
  district: { type: DataTypes.STRING(100), defaultValue: "Wakiso" },
  block: { type: DataTypes.STRING(50) },
  plot: { type: DataTypes.STRING(50) },

  documentCid: { type: DataTypes.STRING(120) },
  documentFilename: { type: DataTypes.STRING(255) },
  documentLocalPath: { type: DataTypes.STRING(500) },
  documentMimeType: { type: DataTypes.STRING(120) },
  documentSizeBytes: { type: DataTypes.BIGINT },

  rejectionReason: { type: DataTypes.STRING(500) },
  reviewedByWallet: { type: DataTypes.STRING(42) },
  reviewedAt: { type: DataTypes.DATE },

  mintTxHash: { type: DataTypes.STRING(66) },
  mintBlockNumber: { type: DataTypes.BIGINT },
  mintedAt: { type: DataTypes.DATE },
}, {
  tableName: "land_parcels",
  indexes: [
    { fields: ["title_number"] },
    { fields: ["owner_wallet"] },
    { fields: ["village"] },
  ],
});
