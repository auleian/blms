import { resetDb } from "./setup.js";
import { ethers } from "ethers";
import { User } from "../models/User.js";
import { Kin } from "../models/Kin.js";
import { KinAttestation } from "../models/KinAttestation.js";
import { Transaction } from "../models/Transaction.js";
import {
  KinAttestationService,
  thresholdFor,
  computeReceiptHash,
  computeReceiptsRoot,
} from "../services/KinAttestationService.js";

const W_SELLER = "0xaaaa000000000000000000000000000000000001";
const W_BUYER  = "0xbbbb000000000000000000000000000000000002";
const T_ID     = 42n;

beforeEach(async () => {
  await resetDb();
  await User.bulkCreate([
    { walletAddress: W_SELLER, role: "LAND_OWNER" },
    { walletAddress: W_BUYER,  role: "LAND_OWNER" },
  ]);
});

/** Helper — seed N kin under W_SELLER and bulk-create their PENDING attestations. */
async function seedAttestations(n, transferId = T_ID) {
  const kin = [];
  for (let i = 0; i < n; i++) {
    const k = await Kin.create({
      ownerWallet: W_SELLER,
      nin:         `NIN${String(i).padStart(11, "0")}`,
      fullName:    `Kin ${i}`,
      phone:       `+25677000000${i}`,
    });
    kin.push(k);
  }
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await KinAttestation.bulkCreate(
    kin.map((k, i) => ({
      transferId,
      kinId:       k.id,
      ownerWallet: W_SELLER,
      kinNIN:      k.nin,
      kinFullName: k.fullName,
      kinPhone:    k.phone,
      otp:         String(100000 + i).padStart(6, "0"),
      vote:        "PENDING",
      expiresAt,
    }))
  );
  return kin;
}

// ------------------------------------------------- threshold formula

describe("thresholdFor", () => {
  test("floor is 5 for small kin counts", () => {
    expect(thresholdFor(1)).toBe(5);
    expect(thresholdFor(5)).toBe(5);
    expect(thresholdFor(6)).toBe(5);
    expect(thresholdFor(7)).toBe(6); // ceil(0.75 * 7) = 6
  });
  test("scales as 75% for larger N", () => {
    expect(thresholdFor(10)).toBe(8);
    expect(thresholdFor(20)).toBe(15);
    expect(thresholdFor(100)).toBe(75);
  });
});

// ------------------------------------------------- receipt hash

describe("computeReceiptHash", () => {
  test("is deterministic for same inputs", () => {
    const a = computeReceiptHash({ transferId: 7, kinNIN: "NIN1", vote: "AGREED", otp: "123456" });
    const b = computeReceiptHash({ transferId: 7, kinNIN: "NIN1", vote: "AGREED", otp: "123456" });
    expect(a).toBe(b);
    expect(a).toMatch(/^0x[0-9a-f]{64}$/);
  });
  test("differs for any field change", () => {
    const base = { transferId: 7, kinNIN: "NIN1", vote: "AGREED", otp: "123456" };
    const a = computeReceiptHash(base);
    expect(computeReceiptHash({ ...base, vote: "OBJECTED" })).not.toBe(a);
    expect(computeReceiptHash({ ...base, otp: "654321" })).not.toBe(a);
    expect(computeReceiptHash({ ...base, kinNIN: "NIN2" })).not.toBe(a);
    expect(computeReceiptHash({ ...base, transferId: 8 })).not.toBe(a);
  });
});

// ------------------------------------------------- receipts root

describe("computeReceiptsRoot", () => {
  test("returns ZeroHash for empty input", () => {
    expect(computeReceiptsRoot([])).toBe(ethers.ZeroHash);
  });
  test("is order-invariant", () => {
    const a = ethers.keccak256(ethers.toUtf8Bytes("a"));
    const b = ethers.keccak256(ethers.toUtf8Bytes("b"));
    const c = ethers.keccak256(ethers.toUtf8Bytes("c"));
    expect(computeReceiptsRoot([a, b, c])).toBe(computeReceiptsRoot([c, b, a]));
    expect(computeReceiptsRoot([a, b, c])).toBe(computeReceiptsRoot([b, a, c]));
  });
});

// ------------------------------------------------- recordVote / getStatus

describe("recordVote", () => {
  test("AGREE updates the row, stamps receiptHash and votedAt", async () => {
    const kin = await seedAttestations(3);
    const target = await KinAttestation.findOne({ where: { kinNIN: kin[0].nin } });

    const { row, status } = await KinAttestationService.recordVote({
      transferId: T_ID, kinNIN: target.kinNIN, otp: target.otp, vote: "AGREED",
    });
    expect(row.vote).toBe("AGREED");
    expect(row.votedAt).toBeInstanceOf(Date);
    expect(row.receiptHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(status.agreed).toBe(1);
    expect(status.objected).toBe(0);
    expect(status.pending).toBe(2);
  });

  test("OBJECT updates the row and surfaces hasObjection", async () => {
    const kin = await seedAttestations(3);
    const target = await KinAttestation.findOne({ where: { kinNIN: kin[0].nin } });
    const { status } = await KinAttestationService.recordVote({
      transferId: T_ID, kinNIN: target.kinNIN, otp: target.otp, vote: "OBJECTED",
    });
    expect(status.objected).toBe(1);
    expect(status.hasObjection).toBe(true);
  });

  test("rejects wrong OTP", async () => {
    await seedAttestations(2);
    const att = await KinAttestation.findOne();
    await expect(
      KinAttestationService.recordVote({
        transferId: T_ID, kinNIN: att.kinNIN, otp: "000000", vote: "AGREED",
      })
    ).rejects.toMatchObject({ status: 400 });
  });

  test("rejects unknown NIN", async () => {
    await seedAttestations(1);
    await expect(
      KinAttestationService.recordVote({
        transferId: T_ID, kinNIN: "UNKNOWN", otp: "123456", vote: "AGREED",
      })
    ).rejects.toMatchObject({ status: 404 });
  });

  test("rejects double-vote", async () => {
    await seedAttestations(1);
    const att = await KinAttestation.findOne();
    await KinAttestationService.recordVote({
      transferId: T_ID, kinNIN: att.kinNIN, otp: att.otp, vote: "AGREED",
    });
    await expect(
      KinAttestationService.recordVote({
        transferId: T_ID, kinNIN: att.kinNIN, otp: att.otp, vote: "AGREED",
      })
    ).rejects.toMatchObject({ status: 409 });
  });

  test("rejects invalid vote string", async () => {
    await seedAttestations(1);
    const att = await KinAttestation.findOne();
    await expect(
      KinAttestationService.recordVote({
        transferId: T_ID, kinNIN: att.kinNIN, otp: att.otp, vote: "MAYBE",
      })
    ).rejects.toMatchObject({ status: 400 });
  });

  test("expires the row when window has passed", async () => {
    await seedAttestations(1);
    const att = await KinAttestation.findOne();
    att.expiresAt = new Date(Date.now() - 1000);
    await att.save();
    await expect(
      KinAttestationService.recordVote({
        transferId: T_ID, kinNIN: att.kinNIN, otp: att.otp, vote: "AGREED",
      })
    ).rejects.toMatchObject({ status: 409 });
    const after = await KinAttestation.findByPk(att.id);
    expect(after.vote).toBe("EXPIRED");
  });
});

// ------------------------------------------------- getStatus

describe("getStatus", () => {
  test("returns null for unknown transfer", async () => {
    expect(await KinAttestationService.getStatus({ transferId: 999 })).toBeNull();
  });

  test("threshold honours floor of 5 even for 5 kin", async () => {
    await seedAttestations(5);
    const status = await KinAttestationService.getStatus({ transferId: T_ID });
    expect(status.total).toBe(5);
    expect(status.threshold).toBe(5);
    expect(status.thresholdMet).toBe(false);
  });

  test("threshold scales to 75% for 10 kin", async () => {
    await seedAttestations(10);
    const status = await KinAttestationService.getStatus({ transferId: T_ID });
    expect(status.threshold).toBe(8);
  });

  test("readyToTally requires threshold met AND no objection", async () => {
    const kin = await seedAttestations(5);
    // 5 agrees, 0 objects → ready
    for (const k of kin) {
      const att = await KinAttestation.findOne({ where: { kinNIN: k.nin } });
      await KinAttestationService.recordVote({
        transferId: T_ID, kinNIN: k.nin, otp: att.otp, vote: "AGREED",
      });
    }
    let status = await KinAttestationService.getStatus({ transferId: T_ID });
    expect(status.readyToTally).toBe(true);

    // Now flip one to OBJECT — should no longer be ready
    const objector = await KinAttestation.findOne();
    objector.vote = "OBJECTED";
    await objector.save();
    status = await KinAttestationService.getStatus({ transferId: T_ID });
    expect(status.readyToTally).toBe(false);
  });
});

// ------------------------------------------------- expireOpenVoting

describe("expireOpenVoting", () => {
  test("flips PENDING → EXPIRED, leaves voted rows alone", async () => {
    await seedAttestations(3);
    const first = await KinAttestation.findOne();
    first.vote = "AGREED";
    await first.save();

    const result = await KinAttestationService.expireOpenVoting({ transferId: T_ID });
    expect(result.expired).toBe(2);
    const all = await KinAttestation.findAll({ where: { transferId: T_ID } });
    expect(all.filter((r) => r.vote === "AGREED")).toHaveLength(1);
    expect(all.filter((r) => r.vote === "EXPIRED")).toHaveLength(2);
  });
});
