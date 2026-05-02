import { useEffect, useState } from "react";
import { kinApi } from "../api/kin.js";
import {
  Container, Button, Alert, Card, CardBody, Chip, Spinner, Field, Input, Select,
} from "../components/ui.jsx";

const RELATIONSHIPS = [
  "Spouse", "Parent", "Child", "Sibling", "Grandparent",
  "Aunt/Uncle", "Cousin", "Guardian", "Family friend", "Other",
];

const EMPTY_FORM = { fullName: "", nin: "", phone: "", relationship: "", notes: "" };

export default function MyKin() {
  const [items, setItems] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  async function load() {
    setError(null);
    try { setItems(await kinApi.listMine()); }
    catch (err) { setError(err?.response?.data?.error ?? err.message); }
  }
  useEffect(() => { load(); }, []);

  function update(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError(null); setSuccess(null); setSubmitting(true);
    try {
      const created = await kinApi.add(form);
      setSuccess(`Added ${created.fullName} to your kin.`);
      setForm(EMPTY_FORM);
      await load();
    } catch (err) {
      setError(err?.response?.data?.error ?? err.message);
    } finally { setSubmitting(false); }
  }

  async function onRemove(id, name) {
    if (!confirm(`Remove ${name} from your kin?`)) return;
    setError(null); setSuccess(null);
    try {
      await kinApi.remove(id);
      setSuccess(`Removed ${name}.`);
      await load();
    } catch (err) {
      setError(err?.response?.data?.error ?? err.message);
    }
  }

  return (
    <Container className="py-10 md:py-14">
      <div className="mb-6">
        <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight mb-3">
          My kin
        </h1>
        <p className="text-slate-600 leading-relaxed max-w-2xl">
          The family members and trusted witnesses who will be consulted when you
          sell. The threshold for approval is <strong>max(5, ceil(0.75 × total))</strong>:
          you must register at least 5 kin to enable a sale, and 75% of however many
          you register must agree before the transfer can proceed past step 4.
        </p>
      </div>

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}
      {success && <div className="mb-4"><Alert severity="success">{success}</Alert></div>}

      <Card className="mb-8">
        <CardBody>
          <h2 className="font-headline text-xl font-bold mb-4">Add a kin</h2>
          <form onSubmit={onSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Full name" required>
              <Input value={form.fullName} onChange={update("fullName")} required placeholder="Nambi Brian Okello" />
            </Field>
            <Field label="National ID number (NIN)" required>
              <Input value={form.nin} onChange={update("nin")} required placeholder="CM..." />
            </Field>
            <Field label="Phone number" required hint="Include country code, e.g. +256770111222">
              <Input value={form.phone} onChange={update("phone")} required placeholder="+256770111222" />
            </Field>
            <Field label="Relationship">
              <Select value={form.relationship} onChange={update("relationship")}>
                <option value="">Select…</option>
                {RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
              </Select>
            </Field>
            <Field label="Notes" className="md:col-span-2">
              <Input value={form.notes} onChange={update("notes")} placeholder="Optional — anything that helps you remember why you trust them." />
            </Field>
            <div className="md:col-span-2">
              <Button type="submit" disabled={submitting}>
                {submitting ? "Adding…" : "Add to roster"}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <h2 className="font-headline text-2xl font-extrabold tracking-tight mb-4">
        Your kin roster {items && <span className="text-slate-400 font-normal text-lg">· {items.length}</span>}
      </h2>

      {!items && <Spinner />}
      {items?.length === 0 && (
        <Alert severity="info">No kin yet. Add your first one above.</Alert>
      )}

      <div className="flex flex-col gap-3">
        {items?.map((k) => (
          <Card key={k.id}>
            <CardBody>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h3 className="font-headline text-lg font-bold mr-1">{k.fullName}</h3>
                    {k.relationship && <Chip variant="primary">{k.relationship}</Chip>}
                  </div>
                  <p className="text-sm text-slate-600">
                    NIN <span className="font-mono">{k.nin}</span> · {k.phone}
                  </p>
                  {k.notes && <p className="text-sm text-slate-500 mt-1">{k.notes}</p>}
                </div>
                <Button variant="danger" size="sm" onClick={() => onRemove(k.id, k.fullName)}>
                  Remove
                </Button>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
    </Container>
  );
}
