import crypto from "node:crypto";
import { LandParcel, SIZE_UNITS, APPLICATION_TYPES } from "../models/LandParcel.js";
import { Document, DOC_TYPES } from "../models/Document.js";
import { User } from "../models/User.js";
import { FIELD_TO_DOC_TYPE, sha256OfFile } from "../middleware/upload.js";

const UNIT_SET = new Set(SIZE_UNITS);
const APP_TYPE_SET = new Set(APPLICATION_TYPES);

// Exposed to the gov-review queue / owner views; localPath is deliberately
// omitted so the on-disk location never leaves the server.
const DOC_ATTRS = ["id", "docType", "fileName", "mimeType", "sizeBytes"];
const withDocs = {
  include: [
    { model: Document, as: "documents", attributes: DOC_ATTRS },
    // Owner identity for the Certificate of Title (name + postal address).
    { model: User, as: "owner", attributes: ["walletAddress", "firstName", "lastName", "poBox"] },
  ],
};

function toLower(addr) { return String(addr).toLowerCase(); }

function badRequest(msg) {
  return Object.assign(new Error(msg), { status: 400 });
}

function notFound(msg) {
  return Object.assign(new Error(msg), { status: 404 });
}

export const TitleService = {
  /**
   * Land owner submits a draft title application with its supporting documents.
   * `files` is multer's `.fields()` map: { surveyReport: [file], ... }.
   * Mandatory documents follow Uganda's registration requirements:
   *   - Survey Report and Deed Plan        — always
   *   - Application form                    — always
   *   - Area Land Committee recommendation  — only for CONVERSION (customary → freehold)
   *   - Land Transfer Forms                 — optional (purchases)
   */
  async createDraft({ ownerWallet, body, files }) {
    if (!body?.titleNumber) throw badRequest("titleNumber is required");
    if (!body?.size) throw badRequest("size is required");
    if (!UNIT_SET.has(body.sizeUnit)) throw badRequest(`sizeUnit must be one of ${[...UNIT_SET].join(", ")}`);

    const applicationType = String(body.applicationType || "").toUpperCase();
    if (!APP_TYPE_SET.has(applicationType)) {
      throw badRequest(`applicationType must be one of ${[...APP_TYPE_SET].join(", ")}`);
    }

    const pick = (field) => files?.[field]?.[0] ?? null;
    const slots = {
      surveyReport: pick("surveyReport"),
      applicationForm: pick("applicationForm"),
      committeeReport: pick("committeeReport"),
      transferForms: pick("transferForms"),
    };

    if (!slots.surveyReport) throw badRequest("Survey Report and Deed Plan is required");
    if (!slots.applicationForm) throw badRequest("Application form is required");
    if (applicationType === "CONVERSION" && !slots.committeeReport) {
      throw badRequest("Area Land Committee recommendation report is required for a conversion (customary → freehold)");
    }

    const exists = await LandParcel.findOne({ where: { titleNumber: body.titleNumber } });
    if (exists) throw badRequest(`titleNumber "${body.titleNumber}" is already submitted or minted`);

    // Hash each attached file, then derive a single bundle hash that goes
    // on-chain as the documentCid — tamper-evidence over the whole application.
    const attachments = Object.entries(slots)
      .filter(([, file]) => file)
      .map(([field, file]) => ({
        docType: FIELD_TO_DOC_TYPE[field],
        file,
        hash: sha256OfFile(file.path),
      }));
    const bundleHash = crypto.createHash("sha256")
      .update(attachments.map((a) => `${a.docType}:${a.hash}`).sort().join("|"))
      .digest("hex");

    const parcel = await LandParcel.create({
      titleNumber: body.titleNumber,
      applicationType,
      ownerWallet: toLower(ownerWallet),
      size: body.size,
      sizeUnit: body.sizeUnit,
      latitude: body.latitude || null,
      longitude: body.longitude || null,
      altitude: body.altitude || null,
      village: body.village || null,
      parish: body.parish || null,
      subcounty: body.subcounty || null,
      county: body.county || null,
      district: body.district || "Wakiso",
      block: body.block || null,
      plot: body.plot || null,
      documentCid: `local:${bundleHash}`,
      status: "DRAFT",
    });

    await Document.bulkCreate(attachments.map((a) => ({
      cid: `local:${a.hash}`,
      docType: a.docType,
      fileName: a.file.originalname,
      mimeType: a.file.mimetype,
      sizeBytes: a.file.size,
      localPath: a.file.path,
      uploadedByWallet: toLower(ownerWallet),
      parcelId: parcel.id,
    })));

    return this.getById(parcel.id);
  },

  async listMine(ownerWallet) {
    return LandParcel.findAll({
      where: { ownerWallet: toLower(ownerWallet) },
      order: [["created_at", "DESC"]],
      ...withDocs,
    });
  },

  async listPending() {
    return LandParcel.findAll({
      where: { status: "DRAFT" },
      order: [["created_at", "ASC"]],
      ...withDocs,
    });
  },

  async getById(id) {
    const parcel = await LandParcel.findByPk(id, withDocs);
    if (!parcel) throw notFound("Title not found");
    return parcel;
  },

  /** Resolve one attachment of a parcel for streaming (includes localPath). */
  async findDocument(parcelId, docType) {
    if (!DOC_TYPES.includes(docType)) throw badRequest("Unknown document type");
    const doc = await Document.findOne({ where: { parcelId, docType } });
    if (!doc || !doc.localPath) throw notFound("Document not found");
    return doc;
  },

  /** Gov official rejects a draft with an optional reason. */
  async reject({ id, reviewedByWallet, reason }) {
    const parcel = await this.getById(id);
    if (parcel.status !== "DRAFT") throw badRequest(`Cannot reject a ${parcel.status} title`);
    parcel.status = "REJECTED";
    parcel.rejectionReason = reason ?? null;
    parcel.reviewedByWallet = toLower(reviewedByWallet);
    parcel.reviewedAt = new Date();
    await parcel.save();
    return parcel;
  },

  /** Frontend reports a successful on-chain mint receipt back to us. */
  async markMinted({ id, reviewedByWallet, tokenId, txHash, blockNumber }) {
    const parcel = await this.getById(id);
    if (parcel.status === "MINTED") return parcel; // idempotent
    if (parcel.status !== "DRAFT") throw badRequest(`Cannot mint a ${parcel.status} title`);
    if (!tokenId) throw badRequest("tokenId is required");
    if (!txHash || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) throw badRequest("Invalid txHash");

    parcel.status = "MINTED";
    parcel.tokenId = tokenId;
    parcel.mintTxHash = txHash;
    parcel.mintBlockNumber = blockNumber ?? null;
    parcel.mintedAt = new Date();
    parcel.reviewedByWallet = toLower(reviewedByWallet);
    parcel.reviewedAt = new Date();
    await parcel.save();
    return parcel;
  },
};
