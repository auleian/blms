import { useEffect, useState } from "react";
import { api } from "../api/client.js";
import { profileApi } from "../api/profile.js";
import { useAuth } from "../auth/AuthContext.jsx";
import {
  Container, Button, Alert, Input, Field, Card, CardBody, Spinner, Chip,
} from "../components/ui.jsx";

const FIELDS = ["firstName", "lastName", "email", "phone", "nin", "poBox"];
const blank = { firstName: "", lastName: "", email: "", phone: "", nin: "", poBox: "" };

export default function Settings() {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState(null);
  const [hasNationalId, setHasNationalId] = useState(false);
  const [idFile, setIdFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  const update = (k) => (e) => { setForm((s) => ({ ...s, [k]: e.target.value })); setSaved(false); };

  useEffect(() => {
    (async () => {
      try {
        const me = await api.get("/api/auth/me").then((r) => r.data);
        setForm({ ...blank, ...Object.fromEntries(FIELDS.map((f) => [f, me[f] ?? ""])) });
        setHasNationalId(!!me.hasNationalId);
      } catch (err) {
        setError(err?.response?.data?.error ?? err.message);
        setForm({ ...blank });
      }
    })();
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null); setSaved(false); setSaving(true);
    try {
      const fd = new FormData();
      FIELDS.forEach((f) => fd.append(f, form[f] ?? ""));
      if (idFile) fd.append("nationalId", idFile);
      const updated = await profileApi.update(fd);
      updateUser(updated);
      setHasNationalId(!!updated.hasNationalId);
      setIdFile(null);
      setSaved(true);
    } catch (err) {
      setError(err?.response?.data?.error ?? err?.message ?? "Could not save profile");
    } finally { setSaving(false); }
  }

  if (!form) return <Container className="py-10"><Spinner /></Container>;

  return (
    <Container size="md" className="py-10 md:py-14">
      <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight mb-3">
        Profile & settings
      </h1>
      <p className="text-slate-600 leading-relaxed mb-6">
        Your name and details appear on your certificates of title and in the public
        registry instead of your wallet address. Your National ID is private — only you
        and government officials can view it.
      </p>

      <div className="mb-5 text-sm text-slate-500">
        Wallet: <span className="font-mono break-all">{user?.walletAddress}</span>
        {user?.role && <Chip variant="primary" className="ml-2">{user.role}</Chip>}
      </div>

      {error && <div className="mb-4"><Alert severity="error">{error}</Alert></div>}
      {saved && <div className="mb-4"><Alert severity="success">Profile saved.</Alert></div>}

      <Card>
        <CardBody>
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <Field label="First name" required className="flex-1">
                <Input value={form.firstName} onChange={update("firstName")} required />
              </Field>
              <Field label="Last name" required className="flex-1">
                <Input value={form.lastName} onChange={update("lastName")} required />
              </Field>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <Field label="Email" className="flex-1">
                <Input type="email" value={form.email} onChange={update("email")} />
              </Field>
              <Field label="Phone" className="flex-1">
                <Input value={form.phone} onChange={update("phone")} />
              </Field>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <Field label="National ID number (NIN)" className="flex-1">
                <Input value={form.nin} onChange={update("nin")} />
              </Field>
              <Field label="Postal address (P.O. Box)" className="flex-1" hint="As printed on your title, e.g. P.O.BOX 140 LUGAZI">
                <Input value={form.poBox} onChange={update("poBox")} />
              </Field>
            </div>

            <div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-sm font-medium text-slate-700">National ID document</span>
                {hasNationalId
                  ? <Chip variant="success">On file</Chip>
                  : <span className="text-xs text-slate-400">(not uploaded)</span>}
              </div>
              <p className="text-xs text-slate-500 mb-1">PDF, PNG, JPG or WebP · max 10 MB. {hasNationalId ? "Uploading a new file replaces the current one." : ""}</p>
              <label className="inline-flex w-full items-center justify-center gap-2 px-4 py-3 border border-dashed border-slate-300 rounded-md cursor-pointer hover:border-uganda-yellow hover:bg-uganda-yellow/5 text-sm text-slate-700">
                {idFile ? `Selected: ${idFile.name}` : "Choose file (PDF / PNG / JPG)"}
                <input
                  type="file" hidden
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  onChange={(e) => { setIdFile(e.target.files?.[0] ?? null); setSaved(false); }}
                />
              </label>
            </div>

            <div className="mt-2">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save profile"}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </Container>
  );
}
