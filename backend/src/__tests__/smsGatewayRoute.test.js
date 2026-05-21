import { resetDb } from "./setup.js";
import express from "express";
import request from "supertest";
import { User } from "../models/User.js";
import { LandParcel } from "../models/LandParcel.js";
import { Kin } from "../models/Kin.js";
import { KinAttestation } from "../models/KinAttestation.js";
import { VerifyAuditLog } from "../models/VerifyAuditLog.js";
import { setSmsGateway } from "../sms/SmsGateway.js";
import { smsGatewayRouter } from "../routes/smsGateway.js";

const W_OWNER = "0xaaaa000000000000000000000000000000000001";
const TITLE = "WKS-2024-0142";

let app;
let sent;

beforeEach(async () => {
  await resetDb();
  await User.bulkCreate([
    { walletAddress: W_OWNER, role: "LAND_OWNER",
      firstName: "NAMUGGA", lastName: "SARAH", nin: "CM00000000Z6789" },
  ]);

  sent = [];
  setSmsGateway({
    async send({ to, message }) {
      sent.push({ to, message });
      return { id: "fake", status: "delivered" };
    },
  });

  app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use("/api/sms-gateway", smsGatewayRouter);
});

afterEach(() => setSmsGateway(null));

async function seedMintedTitle() {
  return LandParcel.create({
    titleNumber: TITLE, tokenId: 1, status: "MINTED",
    ownerWallet: W_OWNER, size: 1, sizeUnit: "SQM", district: "Wakiso",
  });
}

// --------------------------------------------------- VERIFY dispatch

describe("POST /inbound — VERIFY dispatch", () => {
  test("VERIFY <title> <nin4> match: replies via outbound gateway with the MATCH body", async () => {
    await seedMintedTitle();

    const res = await request(app).post("/api/sms-gateway/inbound").send({
      from: "+256770111222",
      message: `VERIFY ${TITLE} 6789`,
    });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("verify_handled");
    expect(res.body.replied).toBe(true);

    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("+256770111222");
    expect(sent[0].message).toContain("MATCH");
    expect(sent[0].message).toContain(TITLE);
    expect(sent[0].message).toContain("NAMUGGA SARAH");

    const log = await VerifyAuditLog.findOne();
    expect(log.verdict).toBe("MATCH");
  });

  test("VERIFY garbage: replies with the help message", async () => {
    const res = await request(app).post("/api/sms-gateway/inbound").send({
      from: "+256770111222", message: "VERIFY hello",
    });
    expect(res.body.status).toBe("verify_handled");
    expect(sent[0].message).toContain("Unrecognised");
  });

  test("VERIFY EXISTS unknown title: replies NOT FOUND", async () => {
    const res = await request(app).post("/api/sms-gateway/inbound").send({
      from: "+1", message: "VERIFY EXISTS NOPE",
    });
    expect(res.body.status).toBe("verify_handled");
    expect(sent[0].message).toContain("NOT FOUND");
  });
});

// --------------------------------------------------- kin AGREE/OBJECT dispatch

describe("POST /inbound — kin AGREE/OBJECT dispatch", () => {
  test("AGREE <otp> with matching pending attestation records the vote (no outbound reply)", async () => {
    const kin = await Kin.create({
      ownerWallet: W_OWNER,
      nin: "NIN0001",
      fullName: "Brother",
      phone: "+256770999888",
    });
    await KinAttestation.create({
      transferId: 42,
      kinId: kin.id,
      ownerWallet: W_OWNER,
      kinNIN: "NIN0001",
      kinFullName: "Brother",
      kinPhone: "+256770999888",
      otp: "482915",
      vote: "PENDING",
      expiresAt: new Date(Date.now() + 86400_000),
    });

    const res = await request(app).post("/api/sms-gateway/inbound").send({
      from: "+256770999888", message: "AGREE 482915",
    });

    expect(res.body.status).toBe("kin_recorded");
    expect(res.body.vote).toBe("AGREED");
    // Kin path is silent — no outbound SMS to the kin.
    expect(sent).toHaveLength(0);
  });

  test("AGREE <otp> with no matching attestation is ignored gracefully", async () => {
    const res = await request(app).post("/api/sms-gateway/inbound").send({
      from: "+256770999888", message: "AGREE 999999",
    });
    expect(res.body.status).toBe("kin_ignored");
    expect(sent).toHaveLength(0);
  });
});

// --------------------------------------------------- unknown / malformed

describe("POST /inbound — unknown messages", () => {
  test("non-VERIFY non-AGREE body returns ignored", async () => {
    const res = await request(app).post("/api/sms-gateway/inbound").send({
      from: "+256770111222", message: "good morning",
    });
    expect(res.body.status).toBe("ignored");
    expect(sent).toHaveLength(0);
    expect(await VerifyAuditLog.count()).toBe(0);
  });

  test("missing fields return 400", async () => {
    const res = await request(app).post("/api/sms-gateway/inbound").send({});
    expect(res.status).toBe(400);
  });

  test("accepts alternative field names (phone/text)", async () => {
    await seedMintedTitle();
    const res = await request(app).post("/api/sms-gateway/inbound").send({
      phone: "+256770111222",
      text: `VERIFY EXISTS ${TITLE}`,
    });
    expect(res.body.status).toBe("verify_handled");
    expect(sent[0].message).toContain("EXISTS");
  });
});
