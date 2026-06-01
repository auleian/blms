import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { titlesApi } from "../api/titles.js";
import { Container, Button, Alert, Spinner } from "../components/ui.jsx";

const MONTHS = [
  "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
  "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER",
];

// "4" -> "04th", "21" -> "21st" etc.
function ordinalDay(d) {
  const s = ["th", "st", "nd", "rd"];
  const v = d % 100;
  const suffix = s[(v - 20) % 10] ?? s[v] ?? s[0];
  return `${String(d).padStart(2, "0")}${suffix}`;
}

function fmtLongDate(iso) {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  return `${ordinalDay(dt.getDate())} day of ${MONTHS[dt.getMonth()]} ${dt.getFullYear()}`;
}

function fmtInstDate(iso) {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-GB"); // dd/mm/yyyy
}

function fmtTime(iso) {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

const REGISTER_BY_TYPE = {
  FREEHOLD: "FREEHOLD REGISTER",
  LEASEHOLD: "LEASEHOLD REGISTER",
  CONVERSION: "FREEHOLD REGISTER", // customary → freehold lands on the freehold register
};

function Crest() {
  const [broken, setBroken] = useState(false);
  if (!broken) {
    return (
      <img
        src="/coat-of-arms.png"
        alt="Coat of arms of the Republic of Uganda"
        className="mx-auto h-28 w-auto object-contain"
        onError={() => setBroken(true)}
      />
    );
  }
  // Fallback emblem if the official image hasn't been added to /public.
  return (
    <div className="mx-auto flex h-28 w-24 flex-col items-center justify-center rounded-sm border border-slate-300 text-slate-400">
      <svg viewBox="0 0 24 24" className="h-12 w-12" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M12 2 4 5v6c0 4.5 3.2 8.3 8 11 4.8-2.7 8-6.5 8-11V5l-8-3Z" />
      </svg>
      <span className="mt-1 text-[9px] font-semibold tracking-wide">UGANDA</span>
    </div>
  );
}

export default function TitleCertificate() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [parcel, setParcel] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try { setParcel(await titlesApi.get(id)); }
      catch (err) { setError(err?.response?.data?.error ?? err.message); }
    })();
  }, [id]);

  if (error) {
    return (
      <Container size="md" className="py-10">
        <Alert severity="error">{error}</Alert>
        <div className="mt-4"><Button variant="text" onClick={() => navigate("/dashboard/my-titles")}>← Back to my titles</Button></div>
      </Container>
    );
  }
  if (!parcel) return <Container className="py-10"><Spinner /></Container>;

  const isMinted = parcel.status === "MINTED";
  const register = REGISTER_BY_TYPE[parcel.applicationType] ?? "FREEHOLD REGISTER";
  const area = parcel.size ? `${Number(parcel.size).toFixed(2)} ${parcel.sizeUnit}` : "—";
  const issuedDate = fmtLongDate(parcel.mintedAt) ?? fmtLongDate(parcel.createdAt);
  const knownAs = [
    parcel.plot && `PLOT ${parcel.plot}`,
    parcel.block && `BLOCK ${parcel.block}`,
    parcel.village && `AT ${parcel.village}`,
  ].filter(Boolean).join(" ");
  const instNo = parcel.mintTxHash ? `INST ${parcel.mintTxHash.slice(2, 16).toUpperCase()}` : "—";

  const ownerName = [parcel.owner?.firstName, parcel.owner?.lastName].filter(Boolean).join(" ").trim();
  const ownerLine = ownerName
    ? `${ownerName.toUpperCase()}${parcel.owner?.poBox ? ` OF ${parcel.owner.poBox.toUpperCase()}` : ""}`
    : parcel.ownerWallet;

  return (
    <Container size="md" className="py-8 md:py-12">
      {/* Print rules: hide everything except the certificate sheet. */}
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #cert-sheet, #cert-sheet * { visibility: visible !important; }
          #cert-sheet { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none !important; border: none !important; }
        }
      `}</style>

      <div className="flex items-center justify-between gap-3 mb-5 cert-controls">
        <Button variant="text" onClick={() => navigate("/dashboard/my-titles")}>← Back to my titles</Button>
        <Button onClick={() => window.print()}>Print / Save PDF</Button>
      </div>

      {!isMinted && (
        <div className="mb-5">
          <Alert severity="warning">
            This is a {parcel.status.toLowerCase()} application — the certificate is provisional and
            is only legally issued once a government official mints the title on-chain.
          </Alert>
        </div>
      )}

      {/* The certificate sheet */}
      <div
        id="cert-sheet"
        className="relative bg-white border border-slate-300 shadow-sm mx-auto px-8 py-10 md:px-14 md:py-12"
        style={{ maxWidth: "820px", fontFamily: "Georgia, 'Times New Roman', serif" }}
      >
        {!isMinted && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="rotate-[-30deg] text-[6rem] font-extrabold tracking-widest text-slate-100 select-none">
              {parcel.status}
            </span>
          </div>
        )}

        <div className="relative">
          {/* Title number, boxed top-right */}
          <div className="flex justify-end mb-2">
            <div className="border border-slate-700 px-4 py-1 text-sm font-semibold tracking-wide">
              {parcel.titleNumber}
            </div>
          </div>

          <Crest />

          <div className="text-center mt-2 space-y-1">
            <p className="text-sm tracking-wide">THE REPUBLIC OF UGANDA</p>
            <p className="text-sm tracking-wide">REGISTRATION OF TITLES ACT</p>
            <h1 className="text-4xl md:text-5xl font-bold mt-3 mb-2">Certificate of Title</h1>
            <p className="text-base tracking-wide">
              <span className="font-semibold">{register}</span>
              <span className="mx-4">VOLUME {parcel.block ? `MKO ${parcel.block}` : "—"}</span>
              <span>FOLIO {parcel.tokenId ?? "—"}</span>
            </p>
          </div>

          <h2 className="text-center text-lg font-semibold mt-6 mb-3 tracking-wide">DESCRIPTION OF LAND</h2>
          <p className="leading-relaxed mb-4">
            <span className="text-xl font-bold">ALL THAT</span> piece of land delineated and edged red on
            the plan hereto annexed containing the following area or thereabouts and situate as follows:
          </p>

          <table className="w-full border border-slate-700 border-collapse mb-3 text-sm">
            <thead>
              <tr>
                <th className="border border-slate-700 px-3 py-1 text-left font-normal w-1/3">Area</th>
                <th className="border border-slate-700 px-3 py-1 text-left font-normal w-1/3">County</th>
                <th className="border border-slate-700 px-3 py-1 text-left font-normal w-1/3">District</th>
              </tr>
            </thead>
            <tbody>
              <tr className="font-semibold">
                <td className="border border-slate-700 px-3 py-1">{area}</td>
                <td className="border border-slate-700 px-3 py-1">{(parcel.county || "—").toUpperCase()}</td>
                <td className="border border-slate-700 px-3 py-1">{(parcel.district || "—").toUpperCase()}</td>
              </tr>
            </tbody>
          </table>

          <p className="leading-relaxed mb-6">
            and known as <span className="font-semibold">{knownAs || "—"}</span> ( AND SUBJECT TO CONDITIONS HEREIN ).
          </p>

          <h2 className="text-center text-lg font-semibold mb-3 tracking-wide">OWNERSHIP</h2>

          <div className="flex gap-6">
            {/* Date / Inst. box */}
            <div className="hidden sm:block shrink-0 w-44 border border-slate-700 px-3 py-3 text-center text-xs leading-relaxed self-start">
              <p>Date, Time and Inst. No.</p>
              <p className="font-semibold mt-1">{fmtInstDate(parcel.mintedAt ?? parcel.createdAt)}</p>
              {fmtTime(parcel.mintedAt ?? parcel.createdAt) && <p>AT {fmtTime(parcel.mintedAt ?? parcel.createdAt)}</p>}
              <p className="mt-1 break-all">{instNo}</p>
            </div>

            <div className="flex-1">
              <p className="font-semibold break-all">{ownerLine}</p>
              {ownerName && (
                <p className="font-mono text-xs text-slate-500 mt-0.5 break-all">{parcel.ownerWallet}</p>
              )}
              <p className="leading-relaxed mt-2">
                {isMinted ? "Is now the proprietor" : "Has applied to be registered as the proprietor"} of an
                estate in {register.includes("FREEHOLD") ? "fee simple" : "leasehold"} in the land above
                described subject to the conditions and incumbrances hereinafter set out.
              </p>
            </div>
          </div>

          <div className="text-center mt-10">
            <p className="font-semibold">Dated this {issuedDate ?? "—"}</p>
            <div className="mt-12 flex flex-col items-center">
              <div className="w-64 border-b border-dotted border-slate-700" />
              <p className="font-semibold tracking-wide mt-1">REGISTRAR OF TITLE</p>
            </div>
          </div>

          <p className="text-xs mt-10">Owner's Copy</p>
        </div>
      </div>

      {/* On-chain provenance — screen only, never printed onto the certificate */}
      <div className="cert-controls mx-auto mt-6 text-xs text-slate-500 space-y-1" style={{ maxWidth: "820px" }}>
        <p className="font-semibold text-slate-600">Blockchain record</p>
        <p>Status: {parcel.status}{parcel.tokenId ? ` · Token #${parcel.tokenId}` : ""}</p>
        {parcel.documentCid && <p className="break-all">Document bundle: {parcel.documentCid}</p>}
        {parcel.mintTxHash && <p className="break-all">Mint tx: {parcel.mintTxHash}</p>}
      </div>
    </Container>
  );
}
