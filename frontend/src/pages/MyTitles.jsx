import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { titlesApi } from "../api/titles.js";
import {
  Container, Button, Alert, Card, CardBody, Chip, Spinner,
} from "../components/ui.jsx";

export default function MyTitles() {
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  async function load() {
    setError(null);
    try {
      // A title only exists once it's been approved & minted on-chain; pending
      // and rejected applications aren't shown here.
      const all = await titlesApi.listMine();
      setItems(all.filter((p) => p.status === "MINTED"));
    } catch (err) { setError(err?.response?.data?.error ?? err.message); }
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
        <Alert severity="info">
          You have no registered titles yet. Titles appear here once a government
          official approves your application and mints it on-chain.
        </Alert>
      )}

      <div className="flex flex-col gap-3">
        {items?.map((p) => (
          <Card
            key={p.id}
            onClick={() => navigate(`/dashboard/my-titles/${p.id}`)}
            className="cursor-pointer transition hover:border-uganda-yellow hover:shadow-md"
          >
            <CardBody>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <h3 className="font-headline text-xl font-bold mr-1">{p.titleNumber}</h3>
                {p.applicationType && <Chip variant="outlined">{p.applicationType}</Chip>}
                {p.tokenId && <Chip variant="success">Token #{p.tokenId}</Chip>}
                <span className="ml-auto text-sm text-uganda-red font-medium">View certificate →</span>
              </div>
              <p className="text-sm text-slate-500">
                {p.size} {p.sizeUnit} · {p.village || "—"}, {p.district}
              </p>
              {p.mintTxHash && (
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
