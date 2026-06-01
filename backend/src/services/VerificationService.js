import { contracts } from "../config/chain.js";
import { DirectoryService } from "./DirectoryService.js";

const SIZE_UNITS = ["SQM", "HECTARES", "ACRES"];
const lower = (a) => String(a).toLowerCase();

function decodeReason(b32) {
  // bytes32 → trimmed UTF-8 string
  try {
    return Buffer.from(b32.slice(2), "hex").toString("utf8").replace(/\0+$/, "");
  } catch { return ""; }
}

function shapeTitle(t) {
  return {
    titleNumber: t.titleNumber,
    size: t.size.toString(),
    sizeUnit: SIZE_UNITS[Number(t.sizeUnit)] ?? String(t.sizeUnit),
    latitude: t.latitude.toString(),
    longitude: t.longitude.toString(),
    altitude: t.altitude.toString(),
    village: t.village,
    documentCid: t.documentCid,
    registeredBy: t.registeredBy,
    registeredAt: Number(t.registeredAt),
  };
}

export const VerificationService = {
  async verifyByTitleNumber(titleNumber) {
    const v = contracts.verification;
    const r = await v.getVerifiedTitleByNumber(titleNumber);
    if (!r.exists) return { exists: false };

    const history = r.history.map((h) => ({
      owner: h.owner,
      timestamp: Number(h.timestamp),
      reason: decodeReason(h.reason),
    }));

    // Resolve wallet → name for the current owner and every former owner.
    const names = await DirectoryService.namesFor([r.currentOwner, ...history.map((h) => h.owner)]);
    const nameOf = (w) => names.get(lower(w)) ?? null;

    return {
      exists: true,
      tokenId: r.tokenId.toString(),
      currentOwner: r.currentOwner,
      currentOwnerName: nameOf(r.currentOwner),
      title: shapeTitle(r.title),
      history: history.map((h) => ({ ...h, ownerName: nameOf(h.owner) })),
    };
  },
};
