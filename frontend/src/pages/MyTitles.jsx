import { useEffect, useState } from "react";
import { titlesApi } from "../api/titles.js";
import {
  Container, Button, Alert, Card, CardBody, Chip, Spinner,
} from "../components/ui.jsx";

const statusVariant = { DRAFT: "warning", MINTED: "success", REJECTED: "error" };

export default function MyTitles() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  async function load() {
    setError(null);
    try { setItems(await titlesApi.listMine()); }
    catch (err) { setError(err?.response?.data?.error ?? err.message); }
  }
  useEffect(() => { load(); }, []);

  return (
    <Container className="py-10 md:py-14">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight">
          My titles
        </h1>
        <Button to="/dashboard/create-title">Register new title</Button>
      </div>

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}
      {!items && <Spinner />}
      {items?.length === 0 && (
        <Alert severity="info">You haven't registered any titles yet.</Alert>
      )}

      <div className="flex flex-col gap-3">
        {items?.map((p) => (
          <Card key={p.id}>
            <CardBody>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <h3 className="font-headline text-xl font-bold mr-1">{p.titleNumber}</h3>
                <Chip variant={statusVariant[p.status] ?? "default"}>{p.status}</Chip>
                {p.tokenId && <Chip>Token #{p.tokenId}</Chip>}
              </div>
              <p className="text-sm text-slate-500">
                {p.size} {p.sizeUnit} · {p.village || "—"}, {p.district}
              </p>
              {p.status === "REJECTED" && p.rejectionReason && (
                <div className="mt-2"><Alert severity="warning">Reason: {p.rejectionReason}</Alert></div>
              )}
              {p.status === "MINTED" && p.mintTxHash && (
                <p className="font-mono text-xs text-slate-500 mt-2">
                  tx {p.mintTxHash.slice(0, 10)}…{p.mintTxHash.slice(-8)}
                </p>
              )}
            </CardBody>
          </Card>
        ))}
      </div>
    </Container>
  );
}
