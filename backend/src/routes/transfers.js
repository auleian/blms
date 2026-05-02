import { Router } from "express";
import { TransferService } from "../services/TransferService.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { ROLES } from "../models/User.js";

export const transfersRouter = Router();

// Seller's FE calls this after a successful on-chain initiateTransfer.
transfersRouter.post("/", requireAuth, async (req, res, next) => {
  try {
    const { transferId, txHash } = req.body ?? {};
    const row = await TransferService.recordInitiated({ transferId, txHash });
    res.status(201).json(row);
  } catch (err) { next(err); }
});

// Any party's FE calls this after their on-chain action to refresh our mirror.
// Optional `step` hint stamps the txHash into the right column.
transfersRouter.patch("/:id/sync", requireAuth, async (req, res, next) => {
  try {
    const { txHash, step } = req.body ?? {};
    const row = await TransferService.syncFromChain({ id: req.params.id, txHash, step });
    res.json(row);
  } catch (err) { next(err); }
});

// "Mine" is the catch-all dashboard list for any role — shows transfers where
// the auth wallet is buyer or seller, in any state.
transfersRouter.get("/mine", requireAuth, async (req, res, next) => {
  try { res.json(await TransferService.listMine(req.auth.walletAddress)); }
  catch (err) { next(err); }
});

// Step 2 — buyer's queue of transfers waiting on their approval.
transfersRouter.get("/pending-buyer", requireAuth, async (req, res, next) => {
  try { res.json(await TransferService.listPendingForBuyer(req.auth.walletAddress)); }
  catch (err) { next(err); }
});

// Step 5 — seller's queue of transfers ready for owner final-confirm.
transfersRouter.get("/pending-owner-confirm", requireAuth, async (req, res, next) => {
  try { res.json(await TransferService.listPendingForOwnerConfirm(req.auth.walletAddress)); }
  catch (err) { next(err); }
});

// Step 3 — compliance officer queue. Any GOV_OFFICIAL can list; on-chain
// role gates who can actually sign.
transfersRouter.get(
  "/pending-compliance",
  requireAuth,
  requireRole(ROLES.GOV_OFFICIAL),
  async (_req, res, next) => {
    try { res.json(await TransferService.listPendingForCompliance()); }
    catch (err) { next(err); }
  }
);

// Step 6 — committing officer queue.
transfersRouter.get(
  "/pending-commit",
  requireAuth,
  requireRole(ROLES.GOV_OFFICIAL),
  async (_req, res, next) => {
    try { res.json(await TransferService.listPendingForCommit()); }
    catch (err) { next(err); }
  }
);

transfersRouter.get("/:id", requireAuth, async (req, res, next) => {
  try { res.json(await TransferService.getById(req.params.id)); }
  catch (err) { next(err); }
});
