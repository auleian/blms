import { useEffect, useState, useCallback } from "react";
import { kinAttestationApi } from "../api/kinAttestation.js";
import { Card, CardBody, Chip, Button, Alert, Field, Input } from "./ui.jsx";

const VOTE_VARIANT = {
  PENDING:  "warning",
  AGREED:   "success",
  OBJECTED: "error",
  EXPIRED:  "default",
};

/**
 * Renders the kin attestation state for a transfer. Two phases of UI:
 *   - Before voting opens (transfer in CompliancePassed): "Open kin voting" button.
 *   - After: live counts, per-kin row, dev-time vote simulator, tally button.
 */
export default function KinAttestationPanel({ row, onChange }) {
  const transferId = row.transferId;
  const [status, setStatus] = useState(null);
  const [list, setList]     = useState(null);
  const [error, setError]   = useState(null);
  const [busy, setBusy]     = useState(null);

  const refresh = useCallback(async () => {
    try {
      const [s, l] = await Promise.all([
        kinAttestationApi.status(transferId).catch(() => null),
        kinAttestationApi.list(transferId).catch(() => []),
      ]);
      setStatus(s);
      setList(l);
    } catch (err) {
      setError(err?.response?.data?.error ?? err.message);
    }
  }, [transferId]);

  useEffect(() => { refresh(); }, [refresh]);

  async function withBusy(label, fn) {
    setError(null); setBusy(label);
    try { await fn(); await refresh(); }
    catch (err) { setError(err?.response?.data?.error ?? err.message ?? "Action failed"); }
    finally { setBusy(null); }
  }

  const open  = () => withBusy("open",  () => kinAttestationApi.open(transferId));
  const tally = () => withBusy("tally", async () => {
    const result = await kinAttestationApi.tally(transferId);
    onChange?.({ ...row, status: "KIN_QUORUM_MET", kinReceiptsRoot: result.root, kinQuorumMet: true });
  });

  // Before kin voting has been opened on this transfer.
  if (!status) {
    if (row.status === "COMPLIANCE_PASSED") {
      return (
        <Card className="mt-3">
          <CardBody>
            <h4 className="font-headline text-base font-bold mb-1">Kin attestation</h4>
            <p className="text-sm text-slate-600 mb-3">
              Step 4 — open the kin notification. Each registered kin gets an OTP they
              can reply with. Once <strong>max(5, 75% of N)</strong> agree (no objections),
              the receipts root can be submitted to chain.
            </p>
            {error && <div className="mb-2"><Alert severity="error">{error}</Alert></div>}
            <Button onClick={open} disabled={busy === "open"} size="sm">
              {busy === "open" ? "Opening…" : "Open kin voting"}
            </Button>
          </CardBody>
        </Card>
      );
    }
    return null;
  }

  return (
    <Card className="mt-3">
      <CardBody>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h4 className="font-headline text-base font-bold">Kin attestation</h4>
          <div className="flex flex-wrap gap-1.5">
            <Chip variant="primary">{status.agreed}/{status.threshold} agreed</Chip>
            {status.pending > 0   && <Chip>{status.pending} pending</Chip>}
            {status.objected > 0  && <Chip variant="error">{status.objected} objected</Chip>}
            {status.thresholdMet  && !status.hasObjection && <Chip variant="success">Threshold met</Chip>}
          </div>
        </div>

        {error && <div className="mb-3"><Alert severity="error">{error}</Alert></div>}

        {status.readyToTally && row.status === "COMPLIANCE_PASSED" && (
          <div className="mb-3">
            <Alert severity="success">
              Threshold met with no objections. Submit the receipts root to chain to advance the transfer to Owner-Confirm.
            </Alert>
            <div className="mt-2">
              <Button variant="success" size="sm" onClick={tally} disabled={busy === "tally"}>
                {busy === "tally" ? "Submitting…" : "Tally and submit on chain"}
              </Button>
            </div>
          </div>
        )}

        {status.hasObjection && (
          <div className="mb-3">
            <Alert severity="warning">
              At least one kin objected. The transfer cannot be tallied as-is — escalate to
              dispute resolution or cancel and start over.
            </Alert>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {(list ?? []).map((a) => (
            <KinAttestationRow key={a.id} att={a} onVoted={refresh} />
          ))}
        </div>
      </CardBody>
    </Card>
  );
}

/**
 * One kin row. For prototype + dev convenience, includes an inline "simulate
 * the kin's SMS reply" form (OTP + agree/object). In production the OTP is
 * delivered via SMS and the kin replies via SMS — see Phase 4. Until then
 * this is the only way to drive the flow.
 */
function KinAttestationRow({ att, onVoted }) {
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  async function vote(decision) {
    setError(null); setBusy(decision);
    try {
      await kinAttestationApi.vote({
        transferId: att.transferId,
        kinNIN: att.kinNIN,
        otp,
        vote: decision,
      });
      onVoted?.();
    } catch (err) {
      setError(err?.response?.data?.error ?? err.message ?? "Vote failed");
    } finally { setBusy(null); }
  }

  const isPending = att.vote === "PENDING";

  return (
    <div className="rounded-md border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <div>
          <p className="text-sm font-semibold">{att.kinFullName}</p>
          <p className="text-xs text-slate-500">
            <span className="font-mono">{att.kinNIN}</span> · {att.kinPhone}
          </p>
        </div>
        <Chip variant={VOTE_VARIANT[att.vote]}>{att.vote}</Chip>
      </div>

      {att.receiptHash && (
        <p className="font-mono text-[10px] text-slate-400 break-all">
          receipt {att.receiptHash}
        </p>
      )}

      {isPending && (
        <div className="mt-2">
          <p className="text-xs text-slate-500 mb-1">
            Dev-time simulator (Phase 4 will replace this with SMS):
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <Field label="OTP" className="flex-1">
              <Input value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="6-digit code" />
            </Field>
            <div className="flex gap-2 sm:items-end">
              <Button size="sm" disabled={busy != null || !otp}
                      onClick={() => vote("AGREED")}>
                {busy === "AGREED" ? "…" : "Agree"}
              </Button>
              <Button size="sm" variant="danger" disabled={busy != null || !otp}
                      onClick={() => vote("OBJECTED")}>
                {busy === "OBJECTED" ? "…" : "Object"}
              </Button>
            </div>
          </div>
          {error && <div className="mt-2"><Alert severity="error">{error}</Alert></div>}
        </div>
      )}
    </div>
  );
}
