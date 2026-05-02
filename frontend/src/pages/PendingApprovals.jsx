import { useEffect, useState } from "react";
import { titlesApi } from "../api/titles.js";
import { getTitleRegistry, SIZE_UNIT } from "../chain/contracts.js";
import {
  Container, Button, Alert, Card, CardBody, Chip, Spinner, Input,
} from "../components/ui.jsx";

const COORD_SCALE = 1_000_000n;

function toScaledInt(maybeFloat) {
  if (maybeFloat === undefined || maybeFloat === null || maybeFloat === "") return 0n;
  const n = Number(maybeFloat);
  if (!Number.isFinite(n)) return 0n;
  return BigInt(Math.round(n * Number(COORD_SCALE)));
}

export default function PendingApprovals() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [reasonById, setReasonById] = useState({});

  async function load() {
    setError(null);
    try { setItems(await titlesApi.listPending()); }
    catch (err) { setError(err?.response?.data?.error ?? err.message); }
  }
  useEffect(() => { load(); }, []);

  async function approveAndMint(parcel) {
    setError(null); setBusyId(parcel.id);
    try {
      const registry = await getTitleRegistry();
      const tx = await registry.mintTitle(
        parcel.ownerWallet,
        parcel.titleNumber,
        BigInt(parcel.size),
        SIZE_UNIT[parcel.sizeUnit] ?? 0,
        toScaledInt(parcel.latitude),
        toScaledInt(parcel.longitude),
        toScaledInt(parcel.altitude),
        parcel.village ?? "",
        parcel.documentCid ?? ""
      );
      const receipt = await tx.wait();

      const ev = receipt.logs.map((l) => {
        try { return registry.interface.parseLog(l); } catch { return null; }
      }).find((p) => p?.name === "TitleMinted");
      const tokenId = ev?.args?.tokenId?.toString();

      await titlesApi.recordMint(parcel.id, {
        tokenId,
        txHash: receipt.hash,
        blockNumber: Number(receipt.blockNumber),
      });
      await load();
    } catch (err) {
      setError(err?.response?.data?.error ?? err.shortMessage ?? err.message ?? "Mint failed");
    } finally { setBusyId(null); }
  }

  async function reject(parcel) {
    setError(null); setBusyId(parcel.id);
    try {
      await titlesApi.reject(parcel.id, reasonById[parcel.id] ?? "");
      await load();
    } catch (err) {
      setError(err?.response?.data?.error ?? err.message);
    } finally { setBusyId(null); }
  }

  return (
    <Container className="py-10 md:py-14">
      <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight mb-3">
        Pending approvals
      </h1>
      <p className="text-slate-600 leading-relaxed mb-6">
        Drafts awaiting government-official review. Approving mints the title NFT from your MetaMask.
      </p>

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}
      {!items && <Spinner />}
      {items?.length === 0 && <Alert severity="success">Nothing pending. Queue is empty.</Alert>}

      <div className="flex flex-col gap-3">
        {items?.map((p) => (
          <Card key={p.id}>
            <CardBody>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <h3 className="font-headline text-xl font-bold mr-1">{p.titleNumber}</h3>
                <Chip variant="warning">DRAFT</Chip>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-4">
                <div>
                  <p className="text-xs text-slate-500">Owner wallet</p>
                  <p className="font-mono text-sm break-all">{p.ownerWallet}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Size</p>
                  <p className="text-sm">{p.size} {p.sizeUnit}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Location</p>
                  <p className="text-sm">
                    {[p.block && `Block ${p.block}`, p.plot && `Plot ${p.plot}`, p.village, p.parish, p.district]
                      .filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Coordinates</p>
                  <p className="text-sm">
                    {p.latitude || "—"}, {p.longitude || "—"} · alt {p.altitude || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Document CID</p>
                  <p className="font-mono text-xs break-all">{p.documentCid}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Document file</p>
                  <a
                    href={`${import.meta.env.VITE_API_BASE_URL}/api/titles/${p.id}/document`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-uganda-red underline underline-offset-2"
                  >
                    {p.documentFilename || "view"}
                  </a>
                </div>
              </div>

              <div className="flex flex-col md:flex-row md:items-center gap-3">
                <Button
                  disabled={busyId === p.id}
                  onClick={() => approveAndMint(p)}
                  className="w-full md:w-auto"
                >
                  {busyId === p.id ? "Minting…" : "Approve & mint"}
                </Button>
                <Input
                  className="md:flex-1"
                  placeholder="Rejection reason (optional)"
                  value={reasonById[p.id] ?? ""}
                  onChange={(e) =>
                    setReasonById((s) => ({ ...s, [p.id]: e.target.value }))
                  }
                />
                <Button
                  variant="danger"
                  disabled={busyId === p.id}
                  onClick={() => reject(p)}
                  className="w-full md:w-auto"
                >
                  Reject
                </Button>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
    </Container>
  );
}
