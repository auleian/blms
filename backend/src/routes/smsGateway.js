import { Router } from "express";
import { KinAttestationService } from "../services/KinAttestationService.js";
import { VerifySmsService } from "../services/VerifySmsService.js";
import { parseKinReply, getSmsGateway } from "../sms/SmsGateway.js";
import { env } from "../config/env.js";

export const smsGatewayRouter = Router();

/**
 * Inbound SMS from the configured gateway. The gateway POSTs the citizen's
 * SMS here; we route to the right handler based on the body's shape.
 *
 * Dispatch order (tried in sequence; first non-null wins):
 *   1. VerifySmsService — anything starting with "VERIFY ..." (replies via outbound SMS).
 *   2. KinAttestationService — "AGREE <otp>" / "OBJECT <otp>" kin votes (no reply needed).
 *   3. Ignored — acknowledged silently so the gateway stops retrying.
 *
 * Body shape (lenient: many providers use different field names):
 *   { from / phone / msisdn, message / text / body }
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

    // 1. VERIFY queries — reply text comes back from the service; we push
    //    it to the citizen via the outbound gateway. Failures here are
    //    logged but we still 200-OK to the gateway so it doesn't retry.
    const verifyReply = await VerifySmsService.handle({ from, body: message });
    if (verifyReply !== null) {
      try {
        await getSmsGateway().send({ to: from, message: verifyReply });
      } catch (err) {
        // eslint-disable-next-line no-console
        console.warn(`[verify-reply] outbound to ${from} failed:`, err?.message ?? err);
      }
      return res.json({ status: "verify_handled", replied: true });
    }

    // 2. Kin AGREE/OBJECT — recorded silently (no reply SMS to the kin).
    const parsedKin = parseKinReply(message);
    if (parsedKin) {
      try {
        const result = await KinAttestationService.recordVoteFromSms({
          from, otp: parsedKin.otp, vote: parsedKin.vote,
        });
        return res.json({
          status: "kin_recorded",
          vote: result.row.vote,
          transferId: result.row.transferId,
          summary: result.status,
        });
      } catch (err) {
        // Treat lookup failures (404) as "ignored" so the gateway doesn't
        // retry; surface other errors normally.
        if (err.status === 404 || err.status === 409) {
          return res.json({ status: "kin_ignored", reason: err.message });
        }
        throw err;
      }
    }

    // 3. Anything else — acknowledge without action so the gateway moves on.
    return res.json({ status: "ignored", reason: "Unrecognised reply format" });
  } catch (err) { next(err); }
});
