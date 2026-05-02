import { Router } from "express";
import { KinAttestationService } from "../services/KinAttestationService.js";
import { parseKinReply } from "../sms/SmsGateway.js";
import { env } from "../config/env.js";

export const smsGatewayRouter = Router();

/**
 * Inbound SMS from the configured gateway. The gateway POSTs the kin's
 * reply here; we parse, validate, and route to the kin attestation service.
 *
 * Body shape (we accept either `from`+`message` or `phone`+`text` to be
 * lenient with different providers):
 *
 *   { from: "+256770111222", message: "AGREE 482915" }
 *
 * Auth: shared secret in `X-Inbound-Secret` header. Empty configured
 * secret disables the check (dev only).
 */
smsGatewayRouter.post("/inbound", async (req, res, next) => {
  try {
    if (env.sms.inboundSecret) {
      const got = req.get("X-Inbound-Secret");
      if (got !== env.sms.inboundSecret) {
        return res.status(401).json({ error: "Invalid inbound secret" });
      }
    }

    const body = req.body ?? {};
    const from    = body.from    ?? body.phone ?? body.msisdn;
    const message = body.message ?? body.text  ?? body.body;

    if (!from || !message) {
      return res.status(400).json({ error: "Body must include from + message" });
    }

    const parsed = parseKinReply(message);
    if (!parsed) {
      // Unrecognised body — acknowledge without action so the gateway
      // doesn't keep retrying.
      return res.json({ status: "ignored", reason: "Unrecognised reply format" });
    }

    const result = await KinAttestationService.recordVoteFromSms({
      from,
      otp:  parsed.otp,
      vote: parsed.vote,
    });

    // Don't echo the row back over the wire — it contains the OTP. Just confirm.
    res.json({
      status: "recorded",
      vote: result.row.vote,
      transferId: result.row.transferId,
      summary: result.status,
    });
  } catch (err) { next(err); }
});
