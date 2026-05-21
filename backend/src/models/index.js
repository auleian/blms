import { sequelize } from "../config/db.js";
import { User } from "./User.js";
import { LandParcel } from "./LandParcel.js";
import { Transaction } from "./Transaction.js";
import { OwnershipHistory } from "./OwnershipHistory.js";
import { Document } from "./Document.js";
import { Dispute } from "./Dispute.js";
import { SubdivisionRequest } from "./SubdivisionRequest.js";
import { Kin } from "./Kin.js";
import { KinAttestation } from "./KinAttestation.js";
import { VerifyAuditLog } from "./VerifyAuditLog.js";

// Wallet is the identity in this system, so most associations key off
// walletAddress rather than User.id.

User.hasMany(LandParcel, { foreignKey: "ownerWallet", sourceKey: "walletAddress", as: "parcels" });
LandParcel.belongsTo(User, { foreignKey: "ownerWallet", targetKey: "walletAddress", as: "owner" });

LandParcel.hasMany(OwnershipHistory, { foreignKey: "tokenId", sourceKey: "tokenId", as: "history" });
OwnershipHistory.belongsTo(LandParcel, { foreignKey: "tokenId", targetKey: "tokenId", as: "parcel" });

LandParcel.hasMany(Transaction, { foreignKey: "tokenId", sourceKey: "tokenId", as: "transactions" });
Transaction.belongsTo(LandParcel, { foreignKey: "tokenId", targetKey: "tokenId", as: "parcel" });

LandParcel.hasMany(Document, { foreignKey: "parcelId", as: "documents" });
Document.belongsTo(LandParcel, { foreignKey: "parcelId", as: "parcel" });

LandParcel.hasMany(Dispute, { foreignKey: "parcelId", as: "disputes" });
Dispute.belongsTo(LandParcel, { foreignKey: "parcelId", as: "parcel" });

LandParcel.hasMany(SubdivisionRequest, { foreignKey: "parentTokenId", sourceKey: "tokenId", as: "subdivisions" });
SubdivisionRequest.belongsTo(LandParcel, { foreignKey: "parentTokenId", targetKey: "tokenId", as: "parent" });

User.hasMany(Kin, { foreignKey: "ownerWallet", sourceKey: "walletAddress", as: "kin" });
Kin.belongsTo(User, { foreignKey: "ownerWallet", targetKey: "walletAddress", as: "owner" });

Kin.hasMany(KinAttestation, { foreignKey: "kinId", as: "attestations", constraints: false });
KinAttestation.belongsTo(Kin, { foreignKey: "kinId", as: "kin", constraints: false });

Transaction.hasMany(KinAttestation, { foreignKey: "transferId", sourceKey: "transferId", as: "kinAttestations", constraints: false });
KinAttestation.belongsTo(Transaction, { foreignKey: "transferId", targetKey: "transferId", as: "transfer", constraints: false });

export {
  sequelize,
  User, LandParcel, Transaction, OwnershipHistory,
  Document, Dispute, SubdivisionRequest,
  Kin, KinAttestation, VerifyAuditLog,
};
