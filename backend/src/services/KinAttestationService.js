import { randomInt } from "node:crypto";
import { ethers } from "ethers";
import { Op } from "sequelize";
import { Kin } from "../models/Kin.js";
import { KinAttestation } from "../models/KinAttestation.js";
import { Transaction } from "../models/Transaction.js";
import { LandParcel } from "../models/LandParcel.js";
import { User } from "../models/User.js";
import { contracts, writableContracts } from "../config/chain.js";
import { getSmsGateway, formatKinOtpMessage } from "../sms/SmsGateway.js";

/** Strip non-digits so "+256 770 111 222" matches "256770111222" matches "0770111222" */
function normPhone(p) {
  if (!p) return "";
  return String(p).replace(/\D/g, "").replace(/^0/, "256");
}

async function lookupOwnerName(walletAddress) {
  const u = await User.findOne({ where: { walletAddress } });
  if (!u) return "the seller";
  const name = [u.firstName, u.lastName].filter(Boolean).join(" ").trim();
  return name || "the seller";
}

const lower = (a) => (a == null ? null : String(a).toLowerCase());
const badRequest = (m) => Object.assign(new Error(m), { status: 400 });
const notFound   = (m) => Object.assign(new Error(m), { status: 404 });
const conflict   = (m) => Object.assign(new Error(m), { status: 409 });
const failed     = (m, code = 500) => Object.assign(new Error(m), { status: code });

const VOTING_TTL_DAYS = 7;
const abiCoder = ethers.AbiCoder.defaultAbiCoder();

function generateOtp() {
  // 6-digit numeric, leading zeros allowed.
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/**
 * Threshold formula: max(5, ceil(0.75 * N)).
 * Locked at openVoting time so adding kin mid-vote doesn't shift the bar.
 */
export function thresholdFor(kinCount) {
  return Math.max(5, Math.ceil(0.75 * kinCount));
}

/**
 * Per-kin commitment hash. Deterministic over (transferId, NIN, vote, OTP).
 *   keccak256(abi.encode(uint256, string, string, string))
 * Anyone with the kin's claimed reply + OTP can recompute and check.
 */
export function computeReceiptHash({ transferId, kinNIN, vote, otp }) {
  return ethers.keccak256(abiCoder.encode(
    ["uint256", "string", "string", "string"],
    [BigInt(transferId), kinNIN, vote, otp]
  ));
}

/**
 * Sorted-concatenation hash of all per-kin receipts. Sorting makes it
 * deterministic regardless of which kin replied first; concatenation
 * keeps it cheap to verify (no Merkle tree needed for prototype scale).
 */
export function computeReceiptsRoot(receiptHashes) {
  if (receiptHashes.length === 0) return ethers.ZeroHash;
  const sorted = [...receiptHashes].sort();
  const concat = "0x" + sorted.map((h) => h.replace(/^0x/, "")).join("");
  return ethers.keccak256(concat);
}

async function readChainTransfer(transferId) {
  return await contracts.transfer.getTransfer(transferId);
}

export const KinAttestationService = {
  /**
   * Step 4 entry — open kin voting for a transfer that has just cleared
   * compliance. Generates an OTP per kin and creates a KinAttestation row
   * for each. Returns the (kin, otp) pairs so the SMS gateway can deliver.
   */
  async openVoting({ transferId }) {
    if (!transferId) throw badRequest("transferId required");

    // Refuse if already opened.
    const existing = await KinAttestation.count({ where: { transferId } });
    if (existing > 0) throw conflict("Kin voting already opened for this transfer");

    // Source of truth for the seller is the chain.
    const chain = await readChainTransfer(transferId);
    if (Number(chain.status) !== 3) {
      // 3 = CompliancePassed
      throw badRequest("Kin voting can only be opened on a transfer in CompliancePassed state");
    }
    const sellerWallet = lower(chain.seller);
    const tokenId = chain.tokenId.toString();

    const kin = await Kin.findAll({ where: { ownerWallet: sellerWallet } });
    if (kin.length === 0) {
      throw badRequest("Seller has no registered kin; cannot open voting");
    }

    // Build a friendly parcel label for the SMS body. Best-effort — fall
    // back to "Token #X" if we don't have a parcel mirror.
    const parcel = await LandParcel.findOne({ where: { tokenId } });
    const parcelLabel = parcel?.titleNumber
      ? `${parcel.titleNumber} (${parcel.village ?? "Wakiso"})`
      : `Token #${tokenId}`;

    // Look up seller name (for SMS body) — by wallet → user → first/last.
    const sellerName = await lookupOwnerName(sellerWallet);

    const expiresAt = new Date(Date.now() + VOTING_TTL_DAYS * 24 * 60 * 60 * 1000);
    const rows = [];
    for (const k of kin) {
      const otp = generateOtp();
      rows.push({
        transferId,
        kinId:       k.id,
        ownerWallet: sellerWallet,
        kinNIN:      k.nin,
        kinFullName: k.fullName,
        kinPhone:    k.phone,
        otp,
        vote:        "PENDING",
        expiresAt,
      });
    }
    await KinAttestation.bulkCreate(rows);

    // Best-effort outbound SMS to each kin. Failures are logged, not
    // thrown — the voting rows already exist; we'll surface a "resend"
    // mechanism later. Console driver succeeds always.
    const gateway = getSmsGateway();
    await Promise.all(rows.map(async (r) => {
      try {
        await gateway.send({
          to: r.kinPhone,
          message: formatKinOtpMessage({
            kinName:    r.kinFullName,
            sellerName,
            parcelLabel,
            otp:        r.otp,
          }),
        });
      } catch (err) {
        // eslint-disable-next-line no-console
        console.warn(`[kin-otp] send to ${r.kinPhone} failed:`, err?.message ?? err);
      }
    }));

    return KinAttestation.findAll({ where: { transferId } });
  },

  /**
   * Resolve a kin's vote arrival by phone number — used by the inbound SMS
   * webhook. Picks the most recent PENDING attestation matching (phone, OTP)
   * across all transfers; ignores stale/already-voted rows.
   */
  async recordVoteFromSms({ from, otp, vote }) {
    if (!from || !otp || !vote) throw badRequest("from, otp, vote required");
    const phoneNorm = normPhone(from);
    const candidate = await KinAttestation.findOne({
      where: { vote: "PENDING", otp: String(otp) },
      order: [["created_at", "DESC"]],
    });
    if (!candidate) throw notFound("No pending attestation matches that OTP");
    if (normPhone(candidate.kinPhone) !== phoneNorm) {
      // Phone mismatch — a different kin's OTP can't be accepted from a
      // stranger's number. We surface this as 'not found' rather than
      // 'mismatch' to avoid leaking which OTPs exist.
      throw notFound("No pending attestation matches that OTP");
    }
    return this.recordVote({
      transferId: Number(candidate.transferId),
      kinNIN:     candidate.kinNIN,
      otp,
      vote,
    });
  },

  async getStatus({ transferId }) {
    const list = await KinAttestation.findAll({ where: { transferId } });
    if (list.length === 0) return null;

    const total    = list.length;
    const agreed   = list.filter((a) => a.vote === "AGREED").length;
    const objected = list.filter((a) => a.vote === "OBJECTED").length;
    const pending  = list.filter((a) => a.vote === "PENDING").length;
    const expired  = list.filter((a) => a.vote === "EXPIRED").length;
    const threshold = thresholdFor(total);
    return {
      transferId,
      total,
      threshold,
      agreed,
      objected,
      pending,
      expired,
      thresholdMet: agreed >= threshold,
      hasObjection: objected > 0,
      readyToTally: agreed >= threshold && objected === 0,
    };
  },

  /**
   * Record a kin's vote. Caller supplies the OTP we issued + their NIN.
   * Returns the updated attestation row plus the latest status snapshot.
   *
   * The vote string MUST be "AGREED" or "OBJECTED" — any other input is rejected.
   */
  async recordVote({ transferId, kinNIN, otp, vote }) {
    if (!transferId || !kinNIN || !otp) throw badRequest("transferId, kinNIN, otp required");
    if (vote !== "AGREED" && vote !== "OBJECTED") {
      throw badRequest("vote must be AGREED or OBJECTED");
    }

    const row = await KinAttestation.findOne({ where: { transferId, kinNIN } });
    if (!row) throw notFound("No open kin attestation matching this NIN for that transfer");
    if (row.vote !== "PENDING") throw conflict("This kin has already voted (or expired)");
    if (row.expiresAt && row.expiresAt < new Date()) {
      row.vote = "EXPIRED";
      await row.save();
      throw conflict("Voting window for this kin has expired");
    }
    if (row.otp !== String(otp)) throw badRequest("OTP mismatch");

    row.vote        = vote;
    row.votedAt     = new Date();
    row.receiptHash = computeReceiptHash({
      transferId,
      kinNIN,
      vote,
      otp: row.otp,
    });
    await row.save();

    const status = await this.getStatus({ transferId });
    return { row, status };
  },

  /**
   * Threshold met + no objections + chain still in CompliancePassed →
   * compute receiptsRoot, submit on chain, persist root in mirror.
   */
  async tallyAndSubmit({ transferId }) {
    const status = await this.getStatus({ transferId });
    if (!status) throw notFound("No kin attestations open for that transfer");
    if (!status.thresholdMet) throw badRequest("Threshold not yet met");
    if (status.hasObjection)  throw badRequest("Cannot tally — at least one kin objected");

    // Re-read chain to be sure we're still in the right state.
    const chain = await readChainTransfer(transferId);
    if (Number(chain.status) !== 3) {
      throw badRequest("Transfer is no longer in CompliancePassed state");
    }

    const positives = await KinAttestation.findAll({
      where: { transferId, vote: "AGREED" },
      order: [["kinNIN", "ASC"]],
    });
    const perKinReceipts = positives.map((r) => r.receiptHash);
    const root = computeReceiptsRoot(perKinReceipts);

    let txHash;
    try {
      const tx = await writableContracts.transferAsRelayer.submitKinQuorum(
        transferId, root, perKinReceipts
      );
      const receipt = await tx.wait();
      txHash = receipt.hash;
    } catch (err) {
      throw failed(`On-chain submitKinQuorum failed: ${err.shortMessage ?? err.message}`);
    }

    // Mirror the result so the FE shows it without re-reading chain.
    const mirror = await Transaction.findOne({ where: { transferId } });
    if (mirror) {
      mirror.kinQuorumMet    = true;
      mirror.kinReceiptsRoot = root;
      mirror.kinQuorumTxHash = txHash;
      mirror.status          = "KIN_QUORUM_MET";
      await mirror.save();
    }

    return { transferId, root, txHash, status: await this.getStatus({ transferId }) };
  },

  /** Mark all PENDING attestations as EXPIRED. Used when transfer is cancelled. */
  async expireOpenVoting({ transferId }) {
    const [count] = await KinAttestation.update(
      { vote: "EXPIRED" },
      { where: { transferId, vote: "PENDING" } }
    );
    return { transferId, expired: count };
  },

  async listForTransfer({ transferId }) {
    return KinAttestation.findAll({
      where: { transferId },
      order: [["created_at", "ASC"]],
    });
  },
};
