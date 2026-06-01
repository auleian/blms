import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api/client.js";
import {
  Container, Button, Input, Alert, Card, CardBody, Chip,
} from "../components/ui.jsx";

function formatTimestamp(unixSeconds) {
  return new Date(unixSeconds * 1000).toLocaleString();
}

function shorten(addr) {
  return addr ? `${addr.slice(0, 8)}…${addr.slice(-6)}` : "";
}

export default function Verify() {
  const [searchParams] = useSearchParams();
  const initial = searchParams.get("titleNumber") ?? "";
  const [titleNumber, setTitleNumber] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const triggered = useRef(false);

  async function lookup(value) {
    const v = (value ?? "").trim();
    if (!v) return;
    setLoading(true); setError(null); setResult(null);
    try {
      const { data } = await api.get(`/api/verify/title/${encodeURIComponent(v)}`);
      setResult(data);
    } catch (err) {
      if (err?.response?.status === 404) setResult({ exists: false });
      else setError(err?.response?.data?.error ?? err?.message ?? "Verification failed");
    } finally { setLoading(false); }
  }

  useEffect(() => {
    if (initial && !triggered.current) {
      triggered.current = true;
      lookup(initial);
    }
  }, [initial]);

  function onSubmit(e) {
    e.preventDefault();
    lookup(titleNumber);
  }

  return (
    <Container size="md" className="py-10 md:py-14">
      <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight mb-3">
        Verify a land title
      </h1>
      <p className="text-slate-600 leading-relaxed mb-6">
        Enter a title number to confirm its current owner and view the full ownership history.
        No account is needed.
      </p>

      <form onSubmit={onSubmit} className="flex flex-col sm:flex-row gap-3 mb-6">
        <Input
          placeholder="e.g. WKS-2024-001"
          value={titleNumber}
          onChange={(e) => setTitleNumber(e.target.value)}
          disabled={loading}
          aria-label="Title number"
        />
        <Button
          type="submit"
          disabled={loading || !titleNumber.trim()}
          className="sm:min-w-30"
        >
          {loading ? "Checking…" : "Verify"}
        </Button>
      </form>

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}

      {result && !result.exists && (
        <Alert severity="warning">No title found for that number.</Alert>
      )}

      {result?.exists && (
        <Card>
          <CardBody>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <h2 className="font-headline text-2xl font-extrabold tracking-tight">
                {result.title.titleNumber}
              </h2>
              <Chip>Token #{result.tokenId}</Chip>
              <Chip variant="success">Verified on-chain</Chip>
            </div>

            <p className="text-xs text-slate-500">Current owner</p>
            {result.currentOwnerName && (
              <p className="text-base font-semibold">{result.currentOwnerName}</p>
            )}
            <p className="font-mono text-sm break-all mb-4">{result.currentOwner}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-4">
              <div>
                <p className="text-xs text-slate-500">Size</p>
                <p className="text-sm">{result.title.size} {result.title.sizeUnit}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Village</p>
                <p className="text-sm">{result.title.village}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500">Document CID</p>
                <p className="font-mono text-sm break-all">
                  {result.title.documentCid || "—"}
                </p>
              </div>
            </div>

            <hr className="my-4 border-slate-200" />

            <h3 className="font-headline text-lg font-bold mb-3">Ownership history</h3>
            <ul className="flex flex-col gap-2">
              {[...result.history].reverse().map((h, i) => {
                const isCurrent = i === 0; // newest entry = the current holder
                return (
                  <li
                    key={i}
                    className={
                      "flex flex-wrap items-center gap-2 text-sm rounded-md border px-3 py-2 " +
                      (isCurrent
                        ? "border-emerald-300 bg-emerald-50/60"
                        : "border-slate-200")
                    }
                  >
                    {isCurrent ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="relative flex h-2.5 w-2.5">
                          <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" />
                          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                        </span>
                        <Chip variant="success">CURRENT</Chip>
                      </span>
                    ) : (
                      <Chip>{h.reason || "EVENT"}</Chip>
                    )}

                    {h.ownerName
                      ? <span className={isCurrent ? "font-semibold" : "font-medium"}>{h.ownerName}</span>
                      : <span className="font-mono text-xs sm:text-sm text-slate-500">{shorten(h.owner)}</span>}
                    {h.ownerName && <span className="font-mono text-xs text-slate-400 hidden sm:inline">{shorten(h.owner)}</span>}

                    <span className="text-xs text-slate-500 ml-auto">
                      {formatTimestamp(h.timestamp)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
      )}
    </Container>
  );
}
