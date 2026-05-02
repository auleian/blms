import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ethers } from "ethers";
import { titlesApi } from "../api/titles.js";
import { transfersApi } from "../api/transfers.js";
import { getTransferContract } from "../chain/contracts.js";
import {
  Container, Button, Alert, Input, Select, Field, Card, CardBody, Spinner,
} from "../components/ui.jsx";

export default function InitiateTransfer() {
  const navigate = useNavigate();
  const [titles, setTitles] = useState(null);
  const [tokenId, setTokenId] = useState("");
  const [buyer, setBuyer] = useState("");
  const [priceEth, setPriceEth] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const all = await titlesApi.listMine();
        setTitles(all.filter((t) => t.status === "MINTED" && t.tokenId));
      } catch (err) { setError(err?.response?.data?.error ?? err.message); }
    })();
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    if (!tokenId) return setError("Choose one of your minted titles.");
    if (!ethers.isAddress(buyer)) return setError("Buyer wallet address is invalid.");

    setSubmitting(true);
    try {
      const contract = await getTransferContract();
      const priceWei = priceEth ? ethers.parseEther(priceEth) : 0n;

      const tx = await contract.initiateTransfer(BigInt(tokenId), buyer, priceWei);
      const receipt = await tx.wait();

      const ev = receipt.logs.map((l) => {
        try { return contract.interface.parseLog(l); } catch { return null; }
      }).find((p) => p?.name === "TransferInitiated");
      const transferId = ev?.args?.transferId?.toString();

      await transfersApi.recordInitiated({ transferId, txHash: receipt.hash });
      navigate("/dashboard/transfers");
    } catch (err) {
      setError(err?.shortMessage ?? err?.response?.data?.error ?? err?.message ?? "Initiation failed");
    } finally { setSubmitting(false); }
  }

  return (
    <Container size="md" className="py-10 md:py-14">
      <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight mb-3">
        Initiate a transfer
      </h1>
      <p className="text-slate-600 leading-relaxed mb-6">
        Pick one of your titles and the buyer's wallet address. After you submit, the buyer
        and a government official must approve before the title moves on-chain.
      </p>

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}
      {!titles && <Spinner />}
      {titles?.length === 0 && (
        <Alert severity="info">You have no minted titles to transfer yet.</Alert>
      )}

      {titles?.length > 0 && (
        <Card>
          <CardBody>
            <form onSubmit={onSubmit} className="flex flex-col gap-4">
              <Field label="Title to transfer" required>
                <Select value={tokenId} onChange={(e) => setTokenId(e.target.value)} required>
                  <option value="">Select a title…</option>
                  {titles.map((t) => (
                    <option key={t.id} value={t.tokenId}>
                      {t.titleNumber} (Token #{t.tokenId}) · {t.size} {t.sizeUnit}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Buyer wallet address" required>
                <Input placeholder="0x..." value={buyer} onChange={(e) => setBuyer(e.target.value)} required />
              </Field>
              <Field label="Price (ETH, optional)">
                <Input type="number" min={0} step="0.001" value={priceEth} onChange={(e) => setPriceEth(e.target.value)} />
              </Field>

              <div className="flex flex-col sm:flex-row gap-3 mt-1">
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Confirming…" : "Initiate transfer"}
                </Button>
                <Button variant="text" onClick={() => navigate("/dashboard/transfers")} disabled={submitting}>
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
