import { useEffect, useState } from "react";
import { subdivisionsApi } from "../api/subdivisions.js";
import SubdivisionRow from "../components/SubdivisionRow.jsx";
import { Container, Alert, Spinner } from "../components/ui.jsx";

export default function PendingSubdivisions() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  async function load() {
    setError(null);
    try { setItems(await subdivisionsApi.listPendingGov()); }
    catch (err) { setError(err?.response?.data?.error ?? err.message); }
  }
  useEffect(() => { load(); }, []);

  function replaceItem(updated) {
    setItems((arr) => arr?.map((r) => (r.id === updated.id ? updated : r)));
  }

  return (
    <Container className="py-10 md:py-14">
      <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight mb-3">
        Pending subdivisions
      </h1>
      <p className="text-slate-600 leading-relaxed mb-6">
        Subdivisions awaiting government-official approval.
      </p>

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}
      {!items && <Spinner />}
      {items?.length === 0 && <Alert severity="success">Queue is empty.</Alert>}

      <div className="flex flex-col gap-3">
        {items?.map((row) => <SubdivisionRow key={row.id} row={row} onChange={replaceItem} />)}
      </div>
    </Container>
  );
}
