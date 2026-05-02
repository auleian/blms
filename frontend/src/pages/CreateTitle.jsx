import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { titlesApi } from "../api/titles.js";
import {
  Container, Button, Alert, Input, Select, Field, Card, CardBody,
} from "../components/ui.jsx";

const SIZE_UNITS = ["SQM", "HECTARES", "ACRES"];

const initial = {
  titleNumber: "",
  size: "",
  sizeUnit: "SQM",
  village: "",
  parish: "",
  subcounty: "",
  county: "",
  district: "Wakiso",
  block: "",
  plot: "",
  latitude: "",
  longitude: "",
  altitude: "",
};

export default function CreateTitle() {
  const navigate = useNavigate();
  const [form, setForm] = useState(initial);
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const update = (field) => (e) => setForm((s) => ({ ...s, [field]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    if (!file) return setError("Please attach a supporting document (PDF, PNG, JPG, or WebP).");
    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => v !== "" && fd.append(k, v));
      fd.append("document", file);
      await titlesApi.create(fd);
      navigate("/dashboard/my-titles");
    } catch (err) {
      setError(err?.response?.data?.error ?? err?.message ?? "Submission failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Container size="md" className="py-10 md:py-14">
      <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight mb-3">
        Register a new land title
      </h1>
      <p className="text-slate-600 leading-relaxed mb-6">
        Submit your application. A government official will review and mint the title on-chain.
      </p>

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}

      <Card>
        <CardBody>
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <Field label="Title number" required>
              <Input placeholder="e.g. WKS-2024-002" value={form.titleNumber} onChange={update("titleNumber")} required />
            </Field>

            <div className="flex flex-col sm:flex-row gap-4">
              <Field label="Size" required className="flex-1">
                <Input type="number" min={1} value={form.size} onChange={update("size")} required />
              </Field>
              <Field label="Unit" className="sm:w-50">
                <Select value={form.sizeUnit} onChange={update("sizeUnit")}>
                  {SIZE_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                </Select>
              </Field>
            </div>

            <h3 className="font-headline text-lg font-bold mt-2">Location</h3>
            <div className="flex flex-col sm:flex-row gap-4">
              <Field label="Village" className="flex-1">
                <Input value={form.village} onChange={update("village")} />
              </Field>
              <Field label="Parish" className="flex-1">
                <Input value={form.parish} onChange={update("parish")} />
              </Field>
            </div>
            <div className="flex flex-col sm:flex-row gap-4">
              <Field label="Subcounty" className="flex-1">
                <Input value={form.subcounty} onChange={update("subcounty")} />
              </Field>
              <Field label="County" className="flex-1">
                <Input value={form.county} onChange={update("county")} />
              </Field>
              <Field label="District" className="flex-1">
                <Input value={form.district} onChange={update("district")} />
              </Field>
            </div>
            <div className="flex flex-col sm:flex-row gap-4">
              <Field label="Block" className="flex-1">
                <Input value={form.block} onChange={update("block")} />
              </Field>
              <Field label="Plot" className="flex-1">
                <Input value={form.plot} onChange={update("plot")} />
              </Field>
            </div>

            <h3 className="font-headline text-lg font-bold mt-2">Coordinates (optional)</h3>
            <div className="flex flex-col sm:flex-row gap-4">
              <Field label="Latitude" className="flex-1">
                <Input value={form.latitude} onChange={update("latitude")} />
              </Field>
              <Field label="Longitude" className="flex-1">
                <Input value={form.longitude} onChange={update("longitude")} />
              </Field>
              <Field label="Altitude (m)" className="flex-1">
                <Input value={form.altitude} onChange={update("altitude")} />
              </Field>
            </div>

            <h3 className="font-headline text-lg font-bold mt-2">Supporting document</h3>
            <label className="inline-flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-slate-300 rounded-md cursor-pointer hover:border-uganda-yellow hover:bg-uganda-yellow/5 text-sm text-slate-700">
              {file ? `Selected: ${file.name}` : "Choose file (PDF / PNG / JPG)"}
              <input
                type="file" hidden
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>

            <div className="flex flex-col sm:flex-row gap-3 mt-2">
              <Button type="submit" disabled={submitting}>
                {submitting ? "Submitting…" : "Submit application"}
              </Button>
              <Button variant="text" onClick={() => navigate("/dashboard")} disabled={submitting}>Cancel</Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </Container>
  );
}
