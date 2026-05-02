import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

// A trusted next-of-kin registered by a land owner. Off-chain because no
// chain action reads from this table directly — it's the input the kin
// attestation service consults when opening voting for a transfer.
export const Kin = sequelize.define("Kin", {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },

  ownerWallet: {
    type: DataTypes.STRING(42),
    allowNull: false,
    set(v) { this.setDataValue("ownerWallet", String(v).toLowerCase()); },
  },

  nin:          { type: DataTypes.STRING(20),  allowNull: false },
  fullName:     { type: DataTypes.STRING(120), allowNull: false },
  phone:        { type: DataTypes.STRING(20),  allowNull: false },
  relationship: { type: DataTypes.STRING(40) },
  notes:        { type: DataTypes.STRING(500) },
}, {
  tableName: "kin",
  indexes: [
    { fields: ["owner_wallet"] },
    { unique: true, fields: ["owner_wallet", "nin"] },
  ],
});
