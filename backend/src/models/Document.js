import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

// The four document types that make up a Ugandan land-title application.
// See TitleService.createDraft for which are mandatory per application type.
export const DOC_TYPES = [
  "SURVEY_DEED_PLAN",   // Survey Report and Deed Plan
  "APPLICATION_FORM",   // Application form (Freehold / Leasehold / Conversion)
  "COMMITTEE_REPORT",   // Area Land Committee recommendation report
  "TRANSFER_FORMS",     // Land Transfer Forms (in case of purchase)
];

export const Document = sequelize.define("Document", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  // Content hash of the file. Not unique: the same scan can legitimately be
  // attached to more than one slot/parcel.
  cid: { type: DataTypes.STRING(100), allowNull: false },
  docType: { type: DataTypes.ENUM(...DOC_TYPES), allowNull: false },
  fileName: { type: DataTypes.STRING(255), allowNull: false },
  mimeType: { type: DataTypes.STRING(120) },
  sizeBytes: { type: DataTypes.BIGINT },
  localPath: { type: DataTypes.STRING(500) },
  uploadedByWallet: { type: DataTypes.STRING(42) },
  parcelId: { type: DataTypes.UUID }, // FK → land_parcels, nullable for pre-mint uploads
}, {
  tableName: "documents",
  indexes: [{ fields: ["cid"] }, { fields: ["parcel_id"] }, { fields: ["doc_type"] }],
});
