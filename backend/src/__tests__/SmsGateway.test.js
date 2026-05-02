import { resetDb } from "./setup.js";
import {
  formatKinOtpMessage,
  parseKinReply,
  setSmsGateway,
} from "../sms/SmsGateway.js";
import { User } from "../models/User.js";
import { Kin } from "../models/Kin.js";
import { KinAttestation } from "../models/KinAttestation.js";
import { KinAttestationService } from "../services/KinAttestationService.js";

const W_SELLER = "0xaaaa000000000000000000000000000000000001";
const T_ID = 7n;

beforeEach(async () => {
  await resetDb();
  await User.bulkCreate([{ walletAddress: W_SELLER, role: "LAND_OWNER" }]);
});

// ----------------------------------------------------- formatter

describe("formatKinOtpMessage", () => {
  test("includes seller, kin name, parcel and OTP", () => {
    const m = formatKinOtpMessage({
      kinName: "Sarah",
      sellerName: "John Doe",
      parcelLabel: "WKS-2024-100 (Kira)",
      otp: "482915",
    });
    expect(m).toContain("John Doe");
    expect(m).toContain("Sarah");
    expect(m).toContain("WKS-2024-100");
    expect(m).toContain("482915");
  });

  test("stays under 320 chars (max 2 SMS)", () => {
    const m = formatKinOtpMessage({
      kinName: "Sarah",
      sellerName: "Some Quite Long Seller Name Person",
      parcelLabel: "Some-Long-Title-Number (Some Long Village Name)",
      otp: "482915",
    });
    expect(m.length).toBeLessThan(320);
  });
});

// ----------------------------------------------------- parser

describe("parseKinReply", () => {
  test("recognises AGREE", () => {
    expect(parseKinReply("AGREE 482915")).toEqual({ vote: "AGREED", otp: "482915" });
  });
  test("recognises OBJECT", () => {
    expect(parseKinReply("OBJECT 482915")).toEqual({ vote: "OBJECTED", otp: "482915" });
  });
  test("tolerates whitespace and case", () => {
    expect(parseKinReply("  agree   482915  ")).toEqual({ vote: "AGREED", otp: "482915" });
    expect(parseKinReply("Object 482915 thanks")).toEqual({ vote: "OBJECTED", otp: "482915" });
  });
  test("rejects garbage", () => {
    expect(parseKinReply("hello")).toBeNull();
    expect(parseKinReply("AGREE")).toBeNull();
    expect(parseKinReply("AGREE abc")).toBeNull();
    expect(parseKinReply(null)).toBeNull();
    expect(parseKinReply(undefined)).toBeNull();
  });
});

// ----------------------------------------------------- recordVoteFromSms (integration)

describe("recordVoteFromSms", () => {
  /** Insert a single PENDING attestation and return its details. */
  async function seedAttestation({ phone, otp = "482915", nin = "NIN0001" }) {
    const k = await Kin.create({
      ownerWallet: W_SELLER,
      nin,
      fullName: "Test Kin",
      phone,
    });
    return KinAttestation.create({
      transferId: T_ID,
      kinId:       k.id,
      ownerWallet: W_SELLER,
      kinNIN:      nin,
      kinFullName: "Test Kin",
      kinPhone:    phone,
      otp,
      vote:        "PENDING",
      expiresAt:   new Date(Date.now() + 86400_000),
    });
  }

  test("records an AGREED vote when phone + OTP match", async () => {
    await seedAttestation({ phone: "+256770111222" });
    const r = await KinAttestationService.recordVoteFromSms({
      from: "+256770111222", otp: "482915", vote: "AGREED",
    });
    expect(r.row.vote).toBe("AGREED");
    expect(r.row.receiptHash).toMatch(/^0x[0-9a-f]{64}$/);
  });

  test("matches phones across local/international format variations", async () => {
    await seedAttestation({ phone: "+256770111222" });
    // Same number, different formatting
    const r = await KinAttestationService.recordVoteFromSms({
      from: "0770111222", otp: "482915", vote: "AGREED",
    });
    expect(r.row.vote).toBe("AGREED");
  });

  test("rejects when phone doesn't belong to that OTP", async () => {
    await seedAttestation({ phone: "+256770111222" });
    await expect(KinAttestationService.recordVoteFromSms({
      from: "+256780999000", otp: "482915", vote: "AGREED",
    })).rejects.toMatchObject({ status: 404 });
  });

  test("rejects for unknown OTP", async () => {
    await seedAttestation({ phone: "+256770111222" });
    await expect(KinAttestationService.recordVoteFromSms({
      from: "+256770111222", otp: "999999", vote: "AGREED",
    })).rejects.toMatchObject({ status: 404 });
  });
});

// ----------------------------------------------------- setSmsGateway

describe("setSmsGateway hook", () => {
  test("can swap in a recording fake", async () => {
    const sent = [];
    setSmsGateway({
      async send({ to, message }) {
        sent.push({ to, message });
        return { id: "fake-1", status: "delivered" };
      },
    });

    const { getSmsGateway } = await import("../sms/SmsGateway.js");
    const g = getSmsGateway();
    await g.send({ to: "+256770111222", message: "hi" });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("+256770111222");

    setSmsGateway(null); // reset for other tests
  });
});
