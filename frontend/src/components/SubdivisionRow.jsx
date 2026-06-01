import { useState } from "react";
import { ethers } from "ethers";
import { useAuth } from "../auth/AuthContext.jsx";
import { subdivisionsApi } from "../api/subdivisions.js";
import { getSubdivisionContract } from "../chain/contracts.js";
import { Card, CardBody, Chip, Button, Alert } from "./ui.jsx";

const statusVariant = { INITIATED: "warning", EXECUTED: "success", CANCELLED: "default" };
const shorten = (a) => (a ? `${a.slice(0, 8)}…${a.slice(-6)}` : "");

export default function SubdivisionRow({ row, onChange }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const isSeller = row.sellerWallet === user?.walletAddress;
  const isBuyer  = row.buyerWallet === user?.walletAddress;
  const isGov    = user?.role === "GOV_OFFICIAL";

  const canApproveBuyer = row.status === "INITIATED" && isBuyer && !row.buyerApproved;
  const canApproveGov   = row.status === "INITIATED" && isGov  && !row.govApproved;
  const canExecute      = row.status === "INITIATED" && row.buyerApproved && row.govApproved;
  const canCancel       = row.status === "INITIATED" && (isSeller || isBuyer || isGov);

  async function withTx(label, fn) {
    setError(null); setBusy(label);
    try {
      const tx = await fn();
      const receipt = await tx.wait();
      const updated = await subdivisionsApi.sync(row.id, receipt.hash);
      onChange?.(updated);
    } catch (err) {
      setError(err?.shortMessage ?? err?.response?.data?.error ?? err.message ?? "Action failed");
    } finally { setBusy(null); }
  }
  const approveBuyer = () => withTx("buyer", async () => (await getSubdivisionContract()).approveAsBuyer(row.subdivisionId));
  const approveGov   = () => withTx("gov",   async () => (await getSubdivisionContract()).approveAsGovOfficial(row.subdivisionId));
  const execute      = () => withTx("execute", async () => (await getSubdivisionContract()).executeSubdivision(row.subdivisionId));
  const cancel       = () => withTx("cancel", async () => (await getSubdivisionContract()).cancelSubdivision(row.subdivisionId, ethers.encodeBytes32String("CANCELLED")));

  return (
    <Card>
      <CardBody>
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <h3 className="font-headline text-lg font-bold mr-1">Subdivision #{row.subdivisionId}</h3>
          <Chip variant={statusVariant[row.status] ?? "default"}>{row.status}</Chip>
          <Chip variant="outlined">Parent #{row.parentTokenId}</Chip>
          {row.newTokenId && <Chip variant="success">New #{row.newTokenId}</Chip>}
          {row.buyerApproved && <Chip variant="success">Buyer ✓</Chip>}
          {row.govApproved && <Chip variant="success">Gov ✓</Chip>}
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
            <p className="text-xs text-slate-500">New parcel</p>
            <p className="text-sm">{row.newTitleNumber} · {row.newSize} {row.newSizeUnit}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Parent residual</p>
            <p className="text-sm">{row.parentNewSize} (after carve-out)</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Price</p>
            <p className="text-sm">
              {row.priceWei && BigInt(row.priceWei) !== 0n ? `${ethers.formatEther(BigInt(row.priceWei))} ETH` : "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Initiated</p>
            <p className="text-sm">{row.initiatedAt ? new Date(row.initiatedAt).toLocaleString() : "—"}</p>
          </div>
        </div>

        {error && <div className="mb-3"><Alert severity="error">{error}</Alert></div>}

        <div className="flex flex-col sm:flex-row flex-wrap gap-2">
          {canApproveBuyer && (
            <Button disabled={busy === "buyer"} onClick={approveBuyer} className="w-full sm:w-auto">
              {busy === "buyer" ? "Approving…" : "Approve as buyer"}
            </Button>
          )}
          {canApproveGov && (
            <Button variant="secondary" disabled={busy === "gov"} onClick={approveGov} className="w-full sm:w-auto">
              {busy === "gov" ? "Approving…" : "Approve as gov official"}
            </Button>
          )}
          {canExecute && (
            <Button variant="success" disabled={busy === "execute"} onClick={execute} className="w-full sm:w-auto">
              {busy === "execute" ? "Executing…" : "Execute subdivision"}
            </Button>
          )}
          {canCancel && (
            <Button variant="danger" disabled={busy === "cancel"} onClick={cancel} className="w-full sm:w-auto">
              {busy === "cancel" ? "Cancelling…" : "Cancel"}
            </Button>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
