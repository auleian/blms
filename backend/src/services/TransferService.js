import { Op } from "sequelize";
import { Transaction } from "../models/Transaction.js";
import { LandParcel } from "../models/LandParcel.js";
import { OwnershipHistory } from "../models/OwnershipHistory.js";
import { contracts, getProvider } from "../config/chain.js";

// Mirror of the on-chain Status enum:
//   0 = None, 1 = Initiated, 2 = BuyerApproved, 3 = CompliancePassed,
//   4 = KinQuorumMet, 5 = OwnerConfirmed, 6 = Committed, 7 = Cancelled
const STATUS_BY_CODE = {
  0: null,
  1: "INITIATED",
  2: "BUYER_APPROVED",
  3: "COMPLIANCE_PASSED",
  4: "KIN_QUORUM_MET",
  5: "OWNER_CONFIRMED",
  6: "COMMITTED",
  7: "CANCELLED",
};

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const ZERO_HASH    = "0x0000000000000000000000000000000000000000000000000000000000000000";

const lower = (a) => (a == null ? null : String(a).toLowerCase());
const badRequest = (m) => Object.assign(new Error(m), { status: 400 });
const notFound   = (m) => Object.assign(new Error(m), { status: 404 });

async function readChainTransfer(transferId) {
  const t = await contracts.transfer.getTransfer(transferId);
  return {
    tokenId: t.tokenId.toString(),
    seller: lower(t.seller),
    buyer: lower(t.buyer),
    priceWei: t.priceWei.toString(),
    buyerApproved:    t.buyerApproved,
    compliancePassed: t.compliancePassed,
    kinQuorumMet:     t.kinQuorumMet,
    ownerConfirmed:   t.ownerConfirmed,
    complianceOfficer: lower(t.complianceOfficer) === ZERO_ADDRESS ? null : lower(t.complianceOfficer),
    lockHash:         t.lockHash === ZERO_HASH ? null : t.lockHash,
    kinReceiptsRoot:  t.kinReceiptsRoot === ZERO_HASH ? null : t.kinReceiptsRoot,
    status: STATUS_BY_CODE[Number(t.status)] ?? "INITIATED",
    createdAt:   Number(t.createdAt),
    committedAt: Number(t.committedAt),
  };
}

async function getReceipt(txHash) {
  if (!txHash) return null;
  try { return await getProvider().getTransactionReceipt(txHash); }
  catch { return null; }
}

async function applyChainState(row, chain, hints = {}) {
  row.status            = chain.status;
  row.buyerApproved     = chain.buyerApproved;
  row.compliancePassed  = chain.compliancePassed;
  row.kinQuorumMet      = chain.kinQuorumMet;
  row.ownerConfirmed    = chain.ownerConfirmed;
  row.complianceOfficer = chain.complianceOfficer;
  row.lockHash          = chain.lockHash;
  row.kinReceiptsRoot   = chain.kinReceiptsRoot;

  // Stamp the tx hash for whichever step this sync is for, if hinted.
  if (hints.txHash && hints.step) {
    const field = `${hints.step}TxHash`;
    if (field in row.dataValues && !row[field]) row[field] = hints.txHash;
  }

  if (chain.status === "COMMITTED" && !row.committedAt) {
    row.committedAt = chain.committedAt ? new Date(chain.committedAt * 1000) : new Date();
  }
  await row.save();

  if (chain.status === "COMMITTED") {
    const parcel = await LandParcel.findOne({ where: { tokenId: row.tokenId } });
    if (parcel && parcel.ownerWallet !== row.buyerWallet) {
      parcel.ownerWallet = row.buyerWallet;
      await parcel.save();
    }
    const existing = await OwnershipHistory.findOne({
      where: { tokenId: row.tokenId, ownerWallet: row.buyerWallet, reason: "SALE" },
    });
    if (!existing) {
      await OwnershipHistory.create({
        tokenId: row.tokenId,
        ownerWallet: row.buyerWallet,
        reason: "SALE",
        recordedAt: row.committedAt ?? new Date(),
        txHash: row.committedTxHash,
      });
    }
  }
}

export const TransferService = {
  async recordInitiated({ transferId, txHash }) {
    if (!transferId) throw badRequest("transferId required");
    const existing = await Transaction.findOne({ where: { transferId } });
    if (existing) return existing; // idempotent

    const chain = await readChainTransfer(transferId);
    await getReceipt(txHash);

    return Transaction.create({
      transferId,
      tokenId: chain.tokenId,
      sellerWallet: chain.seller,
      buyerWallet: chain.buyer,
      priceWei: chain.priceWei,
      status: chain.status,
      buyerApproved:    chain.buyerApproved,
      compliancePassed: chain.compliancePassed,
      kinQuorumMet:     chain.kinQuorumMet,
      ownerConfirmed:   chain.ownerConfirmed,
      complianceOfficer: chain.complianceOfficer,
      lockHash:         chain.lockHash,
      kinReceiptsRoot:  chain.kinReceiptsRoot,
      initiatedTxHash: txHash ?? null,
      initiatedAt: chain.createdAt ? new Date(chain.createdAt * 1000) : new Date(),
      committedAt: chain.committedAt ? new Date(chain.committedAt * 1000) : null,
    });
  },

  /**
   * Re-read the on-chain transfer and update the mirror.
   * @param step  one of 'buyerApproved', 'compliancePassed', 'kinQuorum',
   *              'ownerConfirmed', 'committed'. Optional — used to stamp
   *              the matching txHash field.
   */
  async syncFromChain({ id, txHash, step }) {
    const row = await Transaction.findByPk(id);
    if (!row) throw notFound("Transfer not found");
    const chain = await readChainTransfer(row.transferId);
    await applyChainState(row, chain, { txHash, step });
    return row;
  },

  async listMine(wallet) {
    const w = lower(wallet);
    return Transaction.findAll({
      where: { [Op.or]: [{ sellerWallet: w }, { buyerWallet: w }] },
      order: [["created_at", "DESC"]],
    });
  },

  /** Step 3 queue — transfers waiting on a compliance officer. */
  async listPendingForCompliance() {
    return Transaction.findAll({
      where: { status: "BUYER_APPROVED" },
      order: [["created_at", "ASC"]],
    });
  },

  /** Step 6 queue — transfers waiting on a committing officer. */
  async listPendingForCommit() {
    return Transaction.findAll({
      where: { status: "OWNER_CONFIRMED" },
      order: [["created_at", "ASC"]],
    });
  },

  /** Step 5 — transfers where this owner is being asked to do the final-confirm. */
  async listPendingForOwnerConfirm(wallet) {
    return Transaction.findAll({
      where: { status: "KIN_QUORUM_MET", sellerWallet: lower(wallet) },
      order: [["created_at", "ASC"]],
    });
  },

  /** Step 2 — transfers where this buyer is being asked to approve. */
  async listPendingForBuyer(wallet) {
    return Transaction.findAll({
      where: { status: "INITIATED", buyerWallet: lower(wallet) },
      order: [["created_at", "ASC"]],
    });
  },

  async getById(id) {
    const row = await Transaction.findByPk(id);
    if (!row) throw notFound("Transfer not found");
    return row;
  },
};
