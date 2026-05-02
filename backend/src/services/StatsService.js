import { LandParcel } from "../models/LandParcel.js";
import { Transaction } from "../models/Transaction.js";
import { SubdivisionRequest } from "../models/SubdivisionRequest.js";

export const StatsService = {
  async govSnapshot() {
    const [
      pendingTitles,
      mintedTitles,
      rejectedTitles,
      pendingTransfersCompliance,
      pendingTransfersCommit,
      committedTransfers,
      pendingSubdivisionsGov,
      executedSubdivisions,
    ] = await Promise.all([
      LandParcel.count({ where: { status: "DRAFT" } }),
      LandParcel.count({ where: { status: "MINTED" } }),
      LandParcel.count({ where: { status: "REJECTED" } }),
      Transaction.count({ where: { status: "BUYER_APPROVED" } }),
      Transaction.count({ where: { status: "OWNER_CONFIRMED" } }),
      Transaction.count({ where: { status: "COMMITTED" } }),
      SubdivisionRequest.count({ where: { status: "INITIATED", govApproved: false } }),
      SubdivisionRequest.count({ where: { status: "EXECUTED" } }),
    ]);

    return {
      pending: {
        titles: pendingTitles,
        transfersCompliance: pendingTransfersCompliance,
        transfersCommit: pendingTransfersCommit,
        // Sum kept for back-compat with dashboard tiles that show one number.
        transfers: pendingTransfersCompliance + pendingTransfersCommit,
        subdivisions: pendingSubdivisionsGov,
      },
      lifetime: {
        mintedTitles,
        rejectedTitles,
        committedTransfers,
        executedSubdivisions,
      },
    };
  },
};
