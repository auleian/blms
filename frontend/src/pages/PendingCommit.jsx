import { useEffect, useState } from "react";
import { transfersApi } from "../api/transfers.js";
import TransferRow from "../components/TransferRow.jsx";
import { Container, Alert, Spinner } from "../components/ui.jsx";

export default function PendingCommit() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  async function load() {
    setError(null);
    try { setItems(await transfersApi.listPendingCommit()); }
    catch (err) { setError(err?.response?.data?.error ?? err.message); }
  }
  useEffect(() => { load(); }, []);

  function replaceItem(updated) {
    setItems((arr) => arr?.filter((r) => r.id !== updated.id || updated.status === "OWNER_CONFIRMED"));
  }

  return (
    <Container className="py-10 md:py-14">
      <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight mb-3">
        Pending commit
      </h1>
      <p className="text-slate-600 leading-relaxed mb-6">
        Step 6 — the final commit. Buyer, compliance, kin quorum, and the
        owner have all signed; the package is locked. Signing here moves the
        title on chain. <strong>You cannot modify any field.</strong> If you
        also signed the compliance step on this transfer, the contract will
        refuse your commit signature (separation of duties).
      </p>

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}
      {!items && <Spinner />}
      {items?.length === 0 && <Alert severity="success">Queue is empty.</Alert>}

      <div className="flex flex-col gap-3">
        {items?.map((row) => (
          <TransferRow key={row.id} row={row} onChange={replaceItem} />
        ))}
      </div>
    </Container>
  );
}
