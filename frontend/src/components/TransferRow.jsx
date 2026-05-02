import { useState } from "react";
import { ethers } from "ethers";
import { useAuth } from "../auth/AuthContext.jsx";
import { transfersApi } from "../api/transfers.js";
import { getTransferContract } from "../chain/contracts.js";
import { Card, CardBody, Chip, Button, Alert } from "./ui.jsx";
import KinAttestationPanel from "./KinAttestationPanel.jsx";

// Maps backend status enum → human label + chip variant.
const STATUS_META = {
  INITIATED:         { label: "Awaiting buyer",     variant: "warning" },
  BUYER_APPROVED:    { label: "Awaiting compliance officer", variant: "warning" },
  COMPLIANCE_PASSED: { label: "Awaiting kin quorum",         variant: "warning" },
  KIN_QUORUM_MET:    { label: "Awaiting owner final-confirm", variant: "warning" },
  OWNER_CONFIRMED:   { label: "Awaiting committing officer", variant: "warning" },
  COMMITTED:         { label: "Committed",                   variant: "success" },
  CANCELLED:         { label: "Cancelled",                   variant: "default" },
};

function shorten(addr) {
  return addr ? `${addr.slice(0, 8)}…${addr.slice(-6)}` : "";
}

export default function TransferRow({ row, onChange }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const me = user?.walletAddress?.toLowerCase();
  const isSeller = row.sellerWallet === me;
  const isBuyer  = row.buyerWallet === me;
  const isGov    = user?.role === "GOV_OFFICIAL";
  const wasMyComplianceSign = row.complianceOfficer && row.complianceOfficer === me;

  // Action gating — what the *user* can do given role + current state.
  const canApproveBuyer       = row.status === "INITIATED"       && isBuyer;
  const canMarkCompliance     = row.status === "BUYER_APPROVED"  && isGov;
  const canConfirmAsOwner     = row.status === "KIN_QUORUM_MET"  && isSeller;
  // Committing officer must NOT be the same address that signed compliance.
  // Chain enforces this; we hide the button to avoid wasted gas.
  const canCommit             = row.status === "OWNER_CONFIRMED" && isGov && !wasMyComplianceSign;
  const canCancel = (
    row.status !== "COMMITTED" && row.status !== "CANCELLED"
  ) && (isSeller || isBuyer || isGov);

  const meta = STATUS_META[row.status] ?? { label: row.status, variant: "default" };

  async function withTx(label, step, fn) {
    setError(null); setBusy(label);
    try {
      const tx = await fn();
      const receipt = await tx.wait();
      const updated = await transfersApi.sync(row.id, receipt.hash, step);
      onChange?.(updated);
    } catch (err) {
      setError(err?.shortMessage ?? err?.response?.data?.error ?? err.message ?? "Action failed");
    } finally { setBusy(null); }
  }

  const approveBuyer    = () => withTx("buyer", "buyerApproved",
    async () => (await getTransferContract()).approveAsBuyer(row.transferId));

  const markCompliance  = () => withTx("compliance", "compliancePassed",
    async () => (await getTransferContract()).markCompliancePassed(row.transferId));

  const confirmAsOwner  = () => withTx("owner-confirm", "ownerConfirmed",
    async () => (await getTransferContract()).confirmAsOwner(row.transferId));

  const commit = () => withTx("commit", "committed", async () => {
    const c = await getTransferContract();
    // Read the current lockHash so step 6 signs the exact bytes step 5 emitted.
    const lockHash = row.lockHash ?? await c.previewLockHash(row.transferId);
    return c.commitTransfer(row.transferId, lockHash);
  });

  const cancel = () => withTx("cancel", null,
    async () => (await getTransferContract()).cancelTransfer(
      row.transferId, ethers.encodeBytes32String("CANCELLED")
    ));

  return (
    <Card>
      <CardBody>
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <h3 className="font-headline text-lg font-bold mr-1">Transfer #{row.transferId}</h3>
          <Chip variant={meta.variant}>{meta.label}</Chip>
          <Chip variant="outlined">Token #{row.tokenId}</Chip>
          {row.buyerApproved    && <Chip variant="success">Buyer ✓</Chip>}
          {row.compliancePassed && <Chip variant="success">Compliance ✓</Chip>}
          {row.kinQuorumMet     && <Chip variant="success">Kin ✓</Chip>}
          {row.ownerConfirmed   && <Chip variant="success">Owner ✓</Chip>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <p className="text-xs text-slate-500">Seller</p>
            <p className="font-mono text-sm">{shorten(row.sellerWallet)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Buyer</p>
            <p className="font-mono text-sm">{shorten(row.buyerWallet)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Price</p>
            <p className="text-sm">
              {row.priceWei && row.priceWei !== "0" ? `${ethers.formatEther(row.priceWei)} ETH` : "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Initiated</p>
            <p className="text-sm">{row.initiatedAt ? new Date(row.initiatedAt).toLocaleString() : "—"}</p>
          </div>
          {row.complianceOfficer && (
            <div>
              <p className="text-xs text-slate-500">Compliance officer</p>
              <p className="font-mono text-sm">{shorten(row.complianceOfficer)}</p>
            </div>
          )}
          {row.lockHash && (
            <div>
              <p className="text-xs text-slate-500">Lock hash</p>
              <p className="font-mono text-xs break-all">{row.lockHash}</p>
            </div>
          )}
        </div>

        {row.status === "OWNER_CONFIRMED" && wasMyComplianceSign && (
          <div className="mb-3">
            <Alert severity="warning">
              You signed the compliance step on this transfer. A different
              committing officer must sign the final step (separation of duties).
            </Alert>
          </div>
        )}

        {error && <div className="mb-3"><Alert severity="error">{error}</Alert></div>}

        <div className="flex flex-col sm:flex-row flex-wrap gap-2">
          {canApproveBuyer && (
            <Button disabled={busy === "buyer"} onClick={approveBuyer} className="w-full sm:w-auto">
              {busy === "buyer" ? "Approving…" : "Approve as buyer"}
            </Button>
          )}
          {canMarkCompliance && (
            <Button variant="secondary" disabled={busy === "compliance"} onClick={markCompliance} className="w-full sm:w-auto">
              {busy === "compliance" ? "Signing…" : "Mark compliance passed"}
            </Button>
          )}
          {canConfirmAsOwner && (
            <Button variant="success" disabled={busy === "owner-confirm"} onClick={confirmAsOwner} className="w-full sm:w-auto">
              {busy === "owner-confirm" ? "Confirming…" : "Confirm as owner"}
            </Button>
          )}
          {canCommit && (
            <Button variant="success" disabled={busy === "commit"} onClick={commit} className="w-full sm:w-auto">
              {busy === "commit" ? "Committing…" : "Commit transfer"}
            </Button>
          )}
          {canCancel && (
            <Button variant="danger" disabled={busy === "cancel"} onClick={cancel} className="w-full sm:w-auto">
              {busy === "cancel" ? "Cancelling…" : "Cancel"}
            </Button>
          )}
        </div>

        {(row.status === "COMPLIANCE_PASSED" || row.status === "KIN_QUORUM_MET") && (
          <KinAttestationPanel row={row} onChange={onChange} />
        )}
      </CardBody>
    </Card>
  );
}
