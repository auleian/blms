import { resetDb } from "./setup.js";
import { LandParcel } from "../models/LandParcel.js";
import { Transaction } from "../models/Transaction.js";
import { SubdivisionRequest } from "../models/SubdivisionRequest.js";
import { User } from "../models/User.js";
import { StatsService } from "../services/StatsService.js";

const W1 = "0x1111111111111111111111111111111111111111";
const W2 = "0x2222222222222222222222222222222222222222";

beforeEach(async () => {
  await resetDb();
  await User.bulkCreate([
    { walletAddress: W1, role: "LAND_OWNER" },
    { walletAddress: W2, role: "LAND_OWNER" },
  ]);
});

test("returns zeros on an empty registry", async () => {
  const s = await StatsService.govSnapshot();
  expect(s.pending).toEqual({
    titles: 0,
    transfersCompliance: 0,
    transfersCommit: 0,
    transfers: 0,
    subdivisions: 0,
  });
  expect(s.lifetime).toEqual({
    mintedTitles: 0, rejectedTitles: 0, committedTransfers: 0, executedSubdivisions: 0,
  });
});

test("counts pending vs lifetime correctly across all entities", async () => {
  await LandParcel.bulkCreate([
    { titleNumber: "DR1", status: "DRAFT", ownerWallet: W1, size: 1, sizeUnit: "SQM" },
    { titleNumber: "DR2", status: "DRAFT", ownerWallet: W1, size: 1, sizeUnit: "SQM" },
    { titleNumber: "MN1", tokenId: 10, status: "MINTED", ownerWallet: W1, size: 1, sizeUnit: "SQM" },
    { titleNumber: "MN2", tokenId: 11, status: "MINTED", ownerWallet: W2, size: 1, sizeUnit: "SQM" },
    { titleNumber: "MN3", tokenId: 12, status: "MINTED", ownerWallet: W2, size: 1, sizeUnit: "SQM" },
    { titleNumber: "RJ1", status: "REJECTED", ownerWallet: W1, size: 1, sizeUnit: "SQM" },
  ]);

  await Transaction.bulkCreate([
    // 1 awaiting compliance officer (step 3)
    { transferId: 1, tokenId: 10, sellerWallet: W1, buyerWallet: W2, status: "BUYER_APPROVED" },
    // 2 awaiting committing officer (step 6) — passed all earlier steps
    { transferId: 2, tokenId: 11, sellerWallet: W2, buyerWallet: W1, status: "OWNER_CONFIRMED",
      buyerApproved: true, compliancePassed: true, kinQuorumMet: true, ownerConfirmed: true },
    // 3 a fully-committed transfer
    { transferId: 3, tokenId: 12, sellerWallet: W2, buyerWallet: W1, status: "COMMITTED",
      buyerApproved: true, compliancePassed: true, kinQuorumMet: true, ownerConfirmed: true },
  ]);

  await SubdivisionRequest.bulkCreate([
    { subdivisionId: 1, parentTokenId: 10, parentNewSize: 1, sellerWallet: W1, buyerWallet: W2,
      newTitleNumber: "S1", newSize: 1, newSizeUnit: "SQM", status: "INITIATED", govApproved: false },
    { subdivisionId: 2, parentTokenId: 11, parentNewSize: 1, sellerWallet: W2, buyerWallet: W1,
      newTitleNumber: "S2", newSize: 1, newSizeUnit: "SQM", status: "EXECUTED",  govApproved: true  },
  ]);

  const s = await StatsService.govSnapshot();
  expect(s.pending).toEqual({
    titles: 2,
    transfersCompliance: 1,
    transfersCommit: 1,
    transfers: 2,
    subdivisions: 1,
  });
  expect(s.lifetime).toEqual({
    mintedTitles: 3, rejectedTitles: 1, committedTransfers: 1, executedSubdivisions: 1,
  });
});
