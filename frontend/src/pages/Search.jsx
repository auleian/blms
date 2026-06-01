import { useState } from "react";
import { Link } from "react-router-dom";
import { searchApi } from "../api/search.js";
import {
  Container, Button, Input, Alert, Card, CardBody, Chip, Spinner, Pagination, Field,
} from "../components/ui.jsx";

const PAGE_SIZE = 10;
const shorten = (a) => (a ? `${a.slice(0, 8)}…${a.slice(-6)}` : "");

export default function Search() {
  const [filters, setFilters] = useState({ titleNumber: "", owner: "", village: "", district: "" });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);

  const update = (k) => (e) => setFilters((s) => ({ ...s, [k]: e.target.value }));

  async function runSearch(targetPage = 1) {
    setError(null); setLoading(true);
    try {
      const params = Object.fromEntries(
        Object.entries(filters).filter(([, v]) => v && v.trim())
      );
      params.limit = PAGE_SIZE;
      params.offset = (targetPage - 1) * PAGE_SIZE;
      const result = await searchApi.titles(params);
      setData(result);
      setPage(targetPage);
    } catch (err) {
      setError(err?.response?.data?.error ?? err.message);
    } finally { setLoading(false); }
  }

  function onSubmit(e) {
    e.preventDefault();
    runSearch(1);
  }

  function clearFilters() {
    setFilters({ titleNumber: "", owner: "", village: "", district: "" });
    setData(null); setPage(1);
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 0;

  return (
    <Container className="py-10 md:py-14">
      <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight mb-3">
        Search the registry
      </h1>
      <p className="text-slate-600 leading-relaxed mb-6">
        Browse all minted land titles. Click any result to see the chain-verified record.
        No login required.
      </p>

      <form onSubmit={onSubmit} className="mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <Field label="Title number">
            <Input placeholder="WKS-2024-..." value={filters.titleNumber} onChange={update("titleNumber")} />
          </Field>
          <Field label="Owner (name or wallet)">
            <Input placeholder="e.g. Sseguya or 0x..." value={filters.owner} onChange={update("owner")} />
          </Field>
          <Field label="Village">
            <Input value={filters.village} onChange={update("village")} />
          </Field>
          <Field label="District">
            <Input value={filters.district} onChange={update("district")} />
          </Field>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 mt-4">
          <Button type="submit" disabled={loading}>
            {loading ? "Searching…" : "Search"}
          </Button>
          <Button variant="text" onClick={clearFilters} disabled={loading}>Clear</Button>
        </div>
      </form>

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}
      {loading && <Spinner />}

      {data && (
        <>
          <p className="text-sm text-slate-500 mb-3">
            {data.total} match{data.total === 1 ? "" : "es"}
          </p>

          {data.results.length === 0 && (
            <Alert severity="info">No matching titles found.</Alert>
          )}

          <div className="flex flex-col gap-3">
            {data.results.map((p) => (
              <Card key={p.titleNumber}>
                <CardBody>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-headline text-xl font-bold">{p.titleNumber}</h3>
                      <Chip>Token #{p.tokenId}</Chip>
                    </div>
                    <Link
                      to={`/verify?titleNumber=${encodeURIComponent(p.titleNumber)}`}
                      className="ml-auto text-sm font-semibold text-uganda-red hover:underline"
                    >
                      View on chain →
                    </Link>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">Owner</p>
                      {p.ownerName
                        ? <p className="text-sm font-medium">{p.ownerName}</p>
                        : <p className="font-mono text-sm text-slate-500">{shorten(p.ownerWallet)}</p>}
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Size</p>
                      <p className="text-sm">{p.size} {p.sizeUnit}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Location</p>
                      <p className="text-sm">
                        {[p.village, p.parish, p.district].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </div>
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex justify-center mt-6">
              <Pagination
                count={totalPages}
                page={page}
                onChange={(p) => runSearch(p)}
                disabled={loading}
              />
            </div>
          )}
        </>
      )}
    </Container>
  );
}
