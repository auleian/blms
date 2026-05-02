import { useEffect, useState } from "react";
import { transfersApi } from "../api/transfers.js";
import TransferRow from "../components/TransferRow.jsx";
import { Container, Button, Alert, Spinner } from "../components/ui.jsx";

export default function MyTransfers() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  async function load() {
    setError(null);
    try { setItems(await transfersApi.listMine()); }
    catch (err) { setError(err?.response?.data?.error ?? err.message); }
  }
  useEffect(() => { load(); }, []);

  function replaceItem(updated) {
    setItems((arr) => arr?.map((r) => (r.id === updated.id ? updated : r)));
  }

  return (
    <Container className="py-10 md:py-14">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight">
          My transfers
        </h1>
        <Button to="/dashboard/transfers/new">Initiate new transfer</Button>
      </div>

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}
      {!items && <Spinner />}
      {items?.length === 0 && (
        <Alert severity="info">No transfers yet. Click "Initiate new transfer" to start one.</Alert>
      )}

      <div className="flex flex-col gap-3">
        {items?.map((row) => (
          <TransferRow key={row.id} row={row} onChange={replaceItem} />
        ))}
      </div>
    </Container>
  );
}
