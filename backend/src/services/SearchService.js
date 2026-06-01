import { Op } from "sequelize";
import { LandParcel } from "../models/LandParcel.js";
import { DirectoryService } from "./DirectoryService.js";

const PUBLIC_FIELDS = [
  "titleNumber", "tokenId", "ownerWallet",
  "size", "sizeUnit",
  "latitude", "longitude", "altitude",
  "village", "parish", "subcounty", "county", "district", "block", "plot",
  "documentCid",
  "mintTxHash", "mintBlockNumber", "mintedAt",
];

const lower = (v) => String(v).toLowerCase();
const isAddress = (a) => /^0x[a-f0-9]{40}$/i.test(String(a).trim());

// Public registry browsing — only MINTED parcels are exposed; drafts and
// rejected applications stay private.
export const SearchService = {
  async searchTitles({ titleNumber, owner, village, district, limit = 25, offset = 0 } = {}) {
    const where = { status: "MINTED" };

    if (titleNumber) where.titleNumber = { [Op.like]: `%${titleNumber}%` };
    if (village)     where.village = { [Op.like]: `%${village}%` };
    if (district)    where.district = { [Op.like]: `%${district}%` };

    // The `owner` filter accepts either a wallet address or a person's name.
    if (owner) {
      if (isAddress(owner)) {
        where.ownerWallet = lower(owner);
      } else {
        const wallets = await DirectoryService.walletsByName(owner.trim());
        where.ownerWallet = { [Op.in]: wallets.length ? wallets : ["0x0"] };
      }
    }

    const cap = Math.min(Math.max(Number(limit) || 25, 1), 100);
    const off = Math.max(Number(offset) || 0, 0);

    const { rows, count } = await LandParcel.findAndCountAll({
      where,
      attributes: PUBLIC_FIELDS,
      order: [["minted_at", "DESC"]],
      limit: cap,
      offset: off,
    });

    // Attach the owner's display name (falls back to null → client shows wallet).
    const names = await DirectoryService.namesFor(rows.map((r) => r.ownerWallet));
    const results = rows.map((r) => ({ ...r.toJSON(), ownerName: names.get(r.ownerWallet) ?? null }));

    return { total: count, limit: cap, offset: off, results };
  },
};
