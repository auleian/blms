import { Router } from "express";
import path from "node:path";
import { ProfileService } from "../services/ProfileService.js";
import { requireAuth } from "../middleware/auth.js";
import { uploadDocument, UPLOADS_DIR } from "../middleware/upload.js";
import { ROLES } from "../models/User.js";

export const profileRouter = Router();

// Update the signed-in user's profile (+ optional National ID upload).
profileRouter.patch(
  "/",
  requireAuth,
  uploadDocument.single("nationalId"),
  async (req, res, next) => {
    try {
      const updated = await ProfileService.update({
        walletAddress: req.auth.walletAddress,
        body: req.body,
        file: req.file,
      });
      res.json(updated);
    } catch (err) { next(err); }
  }
);

// Stream a user's National ID — only the owner themselves or a gov official.
profileRouter.get("/:wallet/national-id", requireAuth, async (req, res, next) => {
  try {
    const target = String(req.params.wallet).toLowerCase();
    const isSelf = target === req.auth.walletAddress;
    const isGov = req.auth.role === ROLES.GOV_OFFICIAL;
    if (!isSelf && !isGov) return res.status(403).json({ error: "Forbidden" });

    const user = await ProfileService.getNationalId(target);
    const abs = path.resolve(user.nationalIdLocalPath);
    if (!abs.startsWith(UPLOADS_DIR)) return res.status(400).json({ error: "Invalid path" });
    res.sendFile(abs);
  } catch (err) { next(err); }
});
