import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ethers } from "ethers";
import { titlesApi } from "../api/titles.js";
import { subdivisionsApi } from "../api/subdivisions.js";
import { getSubdivisionContract, SIZE_UNIT } from "../chain/contracts.js";
import {
  Container, Button, Alert, Input, Select, Field, Card, CardBody, Spinner,
} from "../components/ui.jsx";

const COORD_SCALE = 1_000_000n;

function toScaledInt(maybeFloat) {
  if (!maybeFloat) return 0n;
  const n = Number(maybeFloat);
  if (!Number.isFinite(n)) return 0n;
  return BigInt(Math.round(n * Number(COORD_SCALE)));
}

const SIZE_UNITS = ["SQM", "HECTARES", "ACRES"];

export default function InitiateSubdivision() {
  const navigate = useNavigate();
  const [titles, setTitles] = useState(null);
  const [parentTokenId, setParentTokenId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const [form, setForm] = useState({
    parentNewSize: "", buyer: "", priceEth: "",
    newTitleNumber: "", newSize: "", newSizeUnit: "SQM",
    newVillage: "", newLatitude: "", newLongitude: "", newAltitude: "",
    newDocCid: "",
  });
  const update = (k) => (e) => setForm((s) => ({ ...s, [k]: e.target.value }));

  useEffect(() => {
    (async () => {
      try {
        const all = await titlesApi.listMine();
        setTitles(all.filter((t) => t.status === "MINTED" && t.tokenId));
      } catch (err) { setError(err?.response?.data?.error ?? err.message); }
    })();
  }, []);

  const parent = titles?.find((t) => t.tokenId === parentTokenId);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    if (!parentTokenId) return setError("Choose a parent title.");
    if (!ethers.isAddress(form.buyer)) return setError("Buyer wallet is invalid.");
    if (!form.newTitleNumber.trim()) return setError("New title number is required.");

    const parentNewSize = Number(form.parentNewSize);
    const newSize = Number(form.newSize);
    if (!parentNewSize || parentNewSize <= 0) return setError("Residual size must be > 0.");
    if (!newSize || newSize <= 0) return setError("New parcel size must be > 0.");
    if (parent && parentNewSize >= Number(parent.size)) {
      return setError(`Residual must be less than the parent's current size (${parent.size}).`);
    }

    setSubmitting(true);
    try {
      const contract = await getSubdivisionContract();
      const priceWei = form.priceEth ? ethers.parseEther(form.priceEth) : 0n;

      const payload = {
        parentTokenId: BigInt(parentTokenId),
        parentNewSize: BigInt(parentNewSize),
        buyer: form.buyer,
        priceWei,
        newTitleNumber: form.newTitleNumber,
        newSize: BigInt(newSize),
        newSizeUnit: SIZE_UNIT[form.newSizeUnit] ?? 0,
        newLatitude: toScaledInt(form.newLatitude),
        newLongitude: toScaledInt(form.newLongitude),
        newAltitude: toScaledInt(form.newAltitude),
        newVillage: form.newVillage ?? "",
        newDocCid: form.newDocCid ?? "",
      };

      const tx = await contract.initiateSubdivision(payload);
      const receipt = await tx.wait();

      const ev = receipt.logs.map((l) => {
        try { return contract.interface.parseLog(l); } catch { return null; }
      }).find((p) => p?.name === "SubdivisionInitiated");
      const subdivisionId = ev?.args?.id?.toString();

      await subdivisionsApi.recordInitiated({ subdivisionId, txHash: receipt.hash });
      navigate("/dashboard/subdivisions");
    } catch (err) {
      setError(err?.shortMessage ?? err?.response?.data?.error ?? err?.message ?? "Initiation failed");
    } finally { setSubmitting(false); }
  }

  return (
    <Container size="md" className="py-10 md:py-14">
      <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight mb-3">
        Initiate a subdivision
      </h1>
      <p className="text-slate-600 leading-relaxed mb-6">
        Carve a sub-parcel off one of your titles. The original keeps its history at a smaller size;
        a brand-new NFT for the carve-out goes to the buyer once both buyer and a government official approve.
      </p>

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}
      {!titles && <Spinner />}
      {titles?.length === 0 && (
        <Alert severity="info">You have no minted titles to subdivide yet.</Alert>
      )}

      {titles?.length > 0 && (
        <Card>
          <CardBody>
            <form onSubmit={onSubmit} className="flex flex-col gap-4">
              <Field label="Parent title" required>
                <Select value={parentTokenId} onChange={(e) => setParentTokenId(e.target.value)} required>
                  <option value="">Select a title…</option>
                  {titles.map((t) => (
                    <option key={t.id} value={t.tokenId}>
                      {t.titleNumber} (Token #{t.tokenId}) · {t.size} {t.sizeUnit}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field
                label="Residual size of parent"
                required
                hint={parent ? `Current: ${parent.size} ${parent.sizeUnit}` : ""}
              >
                <Input type="number" min={1} value={form.parentNewSize} onChange={update("parentNewSize")} required />
              </Field>

              <hr className="border-slate-200 my-1" />
              <p className="text-[11px] font-extrabold tracking-[0.2em] uppercase text-slate-500">New sub-parcel</p>

              <Field label="Buyer wallet address" required>
                <Input placeholder="0x..." value={form.buyer} onChange={update("buyer")} required />
              </Field>
              <Field label="Price (ETH, optional)">
                <Input type="number" min={0} step="0.001" value={form.priceEth} onChange={update("priceEth")} />
              </Field>

              <Field label="New title number" required>
                <Input placeholder="e.g. WKS-2024-001-A" value={form.newTitleNumber} onChange={update("newTitleNumber")} required />
              </Field>

              <div className="flex flex-col sm:flex-row gap-4">
                <Field label="Sub-parcel size" required className="flex-1">
                  <Input type="number" min={1} value={form.newSize} onChange={update("newSize")} required />
                </Field>
                <Field label="Unit" className="sm:w-50">
                  <Select value={form.newSizeUnit} onChange={update("newSizeUnit")}>
                    {SIZE_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </Select>
                </Field>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <Field label="Village" className="flex-1">
                  <Input value={form.newVillage} onChange={update("newVillage")} />
                </Field>
                <Field label="Document CID (optional)" className="flex-1">
                  <Input value={form.newDocCid} onChange={update("newDocCid")} />
                </Field>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <Field label="Latitude" className="flex-1">
                  <Input value={form.newLatitude} onChange={update("newLatitude")} />
                </Field>
                <Field label="Longitude" className="flex-1">
                  <Input value={form.newLongitude} onChange={update("newLongitude")} />
                </Field>
                <Field label="Altitude (m)" className="flex-1">
                  <Input value={form.newAltitude} onChange={update("newAltitude")} />
                </Field>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 mt-1">
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Confirming…" : "Initiate subdivision"}
                </Button>
                <Button variant="text" onClick={() => navigate("/dashboard/subdivisions")} disabled={submitting}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      )}
    </Container>
  );
}
