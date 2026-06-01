import { Op } from "sequelize";
import { User } from "../models/User.js";
import { displayName } from "./userView.js";

const lower = (a) => String(a).toLowerCase();

// Resolves wallet addresses → human identities. Used to surface owner names
// (instead of bare wallets) in public search, verification and certificates.
export const DirectoryService = {
  /** Map of walletAddress(lowercased) → display name (or null) for the given wallets. */
  async namesFor(wallets) {
    const uniq = [...new Set((wallets ?? []).filter(Boolean).map(lower))];
    if (uniq.length === 0) return new Map();
    const users = await User.findAll({
      where: { walletAddress: { [Op.in]: uniq } },
      attributes: ["walletAddress", "firstName", "lastName"],
    });
    const map = new Map();
    for (const u of users) map.set(u.walletAddress, displayName(u));
    return map;
  },

  /** Wallets of users whose first/last name matches `q` (for name-based search). */
  async walletsByName(q) {
    const like = { [Op.like]: `%${q}%` };
    const users = await User.findAll({
      where: { [Op.or]: [{ firstName: like }, { lastName: like }] },
      attributes: ["walletAddress"],
    });
    return users.map((u) => u.walletAddress);
  },
};
