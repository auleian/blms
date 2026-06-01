import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { titlesApi } from "../api/titles.js";
import {
  Container, Button, Alert, Input, Select, Field, Card, CardBody,
} from "../components/ui.jsx";

const SIZE_UNITS = ["SQM", "HECTARES", "ACRES"];
const APPLICATION_TYPES = ["FREEHOLD", "LEASEHOLD", "CONVERSION"];

// The four document slots of a Ugandan land-title application. `required` is
// the baseline rule; the committee report becomes required for CONVERSION
// (customary → freehold), handled in onSubmit.
const DOC_SLOTS = [
  { field: "surveyReport",    label: "Survey Report and Deed Plan",                 required: true,  hint: "" },
  { field: "applicationForm", label: "Application form",                            required: true,  hint: "The signed Freehold / Leasehold / Conversion form." },
  { field: "committeeReport", label: "Area Land Committee recommendation report",   required: false, hint: "Required when converting customary land to freehold." },
  { field: "transferForms",   label: "Land Transfer Forms",                         required: false, hint: "Attach if the land was acquired by purchase." },
];

const initial = {
  titleNumber: "",
  applicationType: "FREEHOLD",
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
  const [files, setFiles] = useState({}); // field -> File
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const update = (field) => (e) => setForm((s) => ({ ...s, [field]: e.target.value }));
  const setFile = (field) => (e) =>
    setFiles((s) => ({ ...s, [field]: e.target.files?.[0] ?? null }));

  const isConversion = form.applicationType === "CONVERSION";

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);

    if (!files.surveyReport) return setError("Please attach the Survey Report and Deed Plan.");
    if (!files.applicationForm) return setError("Please attach the Application form.");
    if (isConversion && !files.committeeReport) {
      return setError("A conversion (customary → freehold) requires the Area Land Committee recommendation report.");
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => v !== "" && fd.append(k, v));
      DOC_SLOTS.forEach(({ field }) => {
        if (files[field]) fd.append(field, files[field]);
      });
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
        Submit your application and supporting documents. A government official will
        review the attachments and mint the title on-chain.
      </p>

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}

      <Card>
        <CardBody>
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <Field label="Title number" required className="flex-1">
                <Input placeholder="e.g. WKS-2024-002" value={form.titleNumber} onChange={update("titleNumber")} required />
              </Field>
              <Field label="Application type" required className="sm:w-60">
                <Select value={form.applicationType} onChange={update("applicationType")}>
                  {APPLICATION_TYPES.map((t) => (
                    <option key={t} value={t}>{t.charAt(0) + t.slice(1).toLowerCase()}</option>
                  ))}
                </Select>
              </Field>
            </div>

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

            <h3 className="font-headline text-lg font-bold mt-2">Supporting documents</h3>
            <p className="text-sm text-slate-500 -mt-2">PDF, PNG, JPG or WebP · max 10 MB each.</p>

            <div className="flex flex-col gap-3">
              {DOC_SLOTS.map(({ field, label, required, hint }) => {
                const needed = required || (field === "committeeReport" && isConversion);
                const chosen = files[field];
                return (
                  <div key={field}>
                    <div className="flex items-baseline gap-1 mb-1">
                      <span className="text-sm font-medium text-slate-700">{label}</span>
                      {needed
                        ? <span className="text-uganda-red text-sm">*</span>
                        : <span className="text-xs text-slate-400">(optional)</span>}
                    </div>
                    {hint && <p className="text-xs text-slate-500 mb-1">{hint}</p>}
                    <label className="inline-flex w-full items-center justify-center gap-2 px-4 py-3 border border-dashed border-slate-300 rounded-md cursor-pointer hover:border-uganda-yellow hover:bg-uganda-yellow/5 text-sm text-slate-700">
                      {chosen ? `Selected: ${chosen.name}` : "Choose file (PDF / PNG / JPG)"}
                      <input
                        type="file" hidden
                        accept="application/pdf,image/png,image/jpeg,image/webp"
                        onChange={setFile(field)}
                      />
                    </label>
                  </div>
                );
              })}
            </div>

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
