import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";

const uploadsDir = path.resolve("uploads", "documents");
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const id = crypto.randomBytes(8).toString("hex");
    const ext = path.extname(file.originalname).slice(0, 10);
    cb(null, `${Date.now()}-${id}${ext}`);
  },
});

const ALLOWED = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);

const fileFilter = (_req, file, cb) => {
  if (ALLOWED.has(file.mimetype)) cb(null, true);
  else cb(Object.assign(new Error("Unsupported file type — PDF, PNG, JPG, or WebP only"), { status: 400 }));
};

export const uploadDocument = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter,
});

// The four named slots that make up a land-title application. Each accepts at
// most one file; required-vs-optional is enforced in TitleService.createDraft.
export const TITLE_DOC_FIELDS = [
  { name: "surveyReport", maxCount: 1 },     // Survey Report and Deed Plan
  { name: "applicationForm", maxCount: 1 },  // Application form
  { name: "committeeReport", maxCount: 1 },  // Area Land Committee recommendation
  { name: "transferForms", maxCount: 1 },    // Land Transfer Forms
];

// Maps the multipart field name → the DOC_TYPES enum stored on the Document row.
export const FIELD_TO_DOC_TYPE = {
  surveyReport: "SURVEY_DEED_PLAN",
  applicationForm: "APPLICATION_FORM",
  committeeReport: "COMMITTEE_REPORT",
  transferForms: "TRANSFER_FORMS",
};

export const uploadTitleDocuments = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB per file
  fileFilter,
}).fields(TITLE_DOC_FIELDS);

export function sha256OfFile(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export const UPLOADS_DIR = uploadsDir;
