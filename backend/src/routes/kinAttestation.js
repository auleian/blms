import { Router } from "express";
import { KinAttestationService } from "../services/KinAttestationService.js";
import { requireAuth } from "../middleware/auth.js";

export const kinAttestationRouter = Router();

// Open kin voting on a transfer. Caller is typically the seller (ahead of
// the SMS gateway being wired in Phase 4) or any operator who wants to
// kick off the kin notification flow. Idempotent: refuses if already open.
kinAttestationRouter.post("/open/:transferId", requireAuth, async (req, res, next) => {
  try {
    const rows = await KinAttestationService.openVoting({
      transferId: req.params.transferId,
    });
    res.status(201).json(rows);
  } catch (err) { next(err); }
});

// Status snapshot — counts and threshold for the FE to render progress.
kinAttestationRouter.get("/status/:transferId", requireAuth, async (req, res, next) => {
  try {
    const status = await KinAttestationService.getStatus({
      transferId: req.params.transferId,
    });
    if (!status) return res.status(404).json({ error: "No kin attestations for that transfer" });
    res.json(status);
  } catch (err) { next(err); }
});

// Full per-kin list for the FE's progress panel.
kinAttestationRouter.get("/list/:transferId", requireAuth, async (req, res, next) => {
  try {
    const rows = await KinAttestationService.listForTransfer({
      transferId: req.params.transferId,
    });
    // Strip the OTP from the wire — it's a secret only the kin should see.
    const stripped = rows.map((r) => {
      const j = r.toJSON();
      delete j.otp;
      return j;
    });
    res.json(stripped);
  } catch (err) { next(err); }
});

// Receive a kin's vote. In Phase 4 this is called by the SMS gateway
// inbound webhook after parsing AGREE/OBJECT replies. Until then the
// frontend or test harness can POST directly.
kinAttestationRouter.post("/vote", async (req, res, next) => {
  try {
    const { transferId, kinNIN, otp, vote } = req.body ?? {};
    const result = await KinAttestationService.recordVote({ transferId, kinNIN, otp, vote });
    // Strip OTP on the way out.
    const j = result.row.toJSON();
    delete j.otp;
    res.json({ row: j, status: result.status });
  } catch (err) { next(err); }
});

// Tally the result and submit the receiptsRoot on chain. Caller must be
// authenticated; the actual chain submission uses the relayer key, not
// the caller's wallet.
kinAttestationRouter.post("/tally/:transferId", requireAuth, async (req, res, next) => {
  try {
    const result = await KinAttestationService.tallyAndSubmit({
      transferId: req.params.transferId,
    });
    res.json(result);
  } catch (err) { next(err); }
});
