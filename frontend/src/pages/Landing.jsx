import { Link } from "react-router-dom";
import { Icon } from "../components/ui.jsx";
import heroImage from "../assets/hero_image.png";

const STEPS = [
  {
    n: "01",
    icon: "account_balance_wallet",
    title: "Connect a MetaMask wallet",
    body: "Your wallet is your identity. There are no passwords. Sign one free message to prove you control the address.",
  },
  {
    n: "02",
    icon: "description",
    title: "Submit your parcel",
    body: "Enter the parcel details (block, plot, coordinates, size, village) and upload your supporting deed (PDF or image).",
  },
  {
    n: "03",
    icon: "how_to_reg",
    title: "Ministry reviews & approves",
    body: "A government official from the Ministry of Lands audits your submission and either approves or rejects it with a reason.",
  },
  {
    n: "04",
    icon: "assignment_turned_in",
    title: "Title is minted on-chain",
    body: "Your title becomes an NFT anchored to the public ledger. Anyone can verify it, but only you can transfer it.",
  },
];

const ROLES = [
  {
    chip: "Land owners",
    title: "Register, transfer & subdivide",
    body: "Submit deeds, sell parcels to other wallets, or carve a plot into smaller pieces. Every step needs your signature.",
    bullets: ["Wallet-based identity", "Drag-and-drop deed upload", "Track every application status"],
    cta: "Sign in as land owner",
    to: "/login",
  },
  {
    chip: "Ministry officials",
    title: "Audit & approve every application",
    body: "Triage incoming title drafts and multi-party transfers. Every approval is signed and recorded on-chain.",
    bullets: ["One queue per application type", "Reject with reason", "Cumulative activity stats"],
    cta: "Sign in as official",
    to: "/login",
  },
  {
    chip: "Anyone",
    title: "Verify any title, no account needed",
    body: "Search by title number, owner, or village to see the full ownership history, verified directly against the chain.",
    bullets: ["No login required", "Read straight from the blockchain", "Full ownership history"],
    cta: "Verify a title",
    to: "/verify",
  },
];

const REASONS = [
  {
    icon: "lock",
    title: "Tamper-evident",
    body: "Every change is signed by a wallet and timestamped on the chain. Not even the ministry can rewrite history.",
  },
  {
    icon: "public",
    title: "Publicly verifiable",
    body: "The chain is open. Anyone can confirm a title's owner without trusting a single database or middleman.",
  },
  {
    icon: "gavel",
    title: "Multi-party safety",
    body: "Sales need three signatures from the buyer, seller, and a ministry official before ownership actually moves.",
  },
  {
    icon: "history",
    title: "Permanent audit trail",
    body: "Every mint, transfer, and subdivision is recorded forever. Disputes can be settled by reading the ledger.",
  },
];

export default function Landing() {
  return (
    <div className="bg-[#F4F6F8] text-near-black">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 md:py-20">
        <Hero />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 pb-12 md:pb-20">
        <HowItWorks />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 pb-12 md:pb-20">
        <Roles />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 pb-12 md:pb-20">
        <WhyBlockchain />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 pb-20 md:pb-28">
        <FinalCta />
      </div>
    </div>
  );
}

/* ---------- Hero ---------- */

function Hero() {
  return (
    <div className="relative overflow-hidden rounded-2xl shadow-[0_24px_48px_-24px_rgba(10,10,10,0.45)]">
      {/* Background photo */}
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${heroImage})` }}
        aria-hidden="true"
      />
      {/* Left-heavy dark gradient so the text stays readable while the photo still shows on the right */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg, rgba(10,10,10,0.72) 0%, rgba(10,10,10,0.55) 35%, rgba(10,10,10,0.25) 70%, rgba(10,10,10,0.05) 100%)",
        }}
        aria-hidden="true"
      />
      {/* Flag accent at the top edge */}
      <div
        className="absolute top-0 left-0 right-0 h-1"
        style={{
          background:
            "linear-gradient(to right, #0A0A0A 33%, #F5C518 33%, #F5C518 66%, #E03A2C 66%)",
        }}
        aria-hidden="true"
      />

      <div className="relative px-6 sm:px-10 md:px-14 py-16 md:py-24 max-w-3xl">
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <span className="inline-flex items-center gap-1.5 bg-uganda-yellow text-uganda-black px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-[0.18em]">
            <Icon name="verified" className="text-[14px]" />
            Wakiso District · Public Pilot
          </span>
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/70">
            Blockchain Land Management System (BLMS)
          </span>
        </div>

        <h1 className="font-headline text-4xl md:text-6xl font-extrabold leading-[1.05] tracking-tight mb-3 text-white">
          Blockchain-backed land titles for Wakiso.
        </h1>
        <p className="text-uganda-yellow font-bold uppercase tracking-[0.2em] text-xs mb-5">
          Ministry of Lands, Housing &amp; Urban Development
        </p>
        <p className="text-white/80 max-w-xl leading-relaxed mb-8 text-base md:text-lg">
          A proof-of-concept land registry built on Ethereum smart contracts.
          We replace paper deeds with NFTs, multi-party signatures, and a public ledger.
          Title fraud, forged deeds, and registry opacity become tractable problems.
        </p>

        <div className="flex flex-col sm:flex-row gap-3">
          <Link
            to="/verify"
            className="inline-flex items-center justify-center gap-2 bg-uganda-yellow text-uganda-black hover:bg-uganda-yellow-dark transition-colors px-6 py-3 rounded-md font-bold text-[13px] uppercase tracking-[0.12em]"
          >
            Verify a title
            <Icon name="arrow_forward" className="text-[18px]" />
          </Link>
          <Link
            to="/login"
            className="inline-flex items-center justify-center gap-2 border border-white/40 hover:border-white hover:bg-white/10 transition-colors px-6 py-3 rounded-md font-bold text-[13px] uppercase tracking-[0.12em] text-white"
          >
            Connect MetaMask
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ---------- How it works ---------- */

function HowItWorks() {
  return (
    <div className="bg-[#ECEFF2] rounded-2xl p-6 md:p-10">
      <SectionHeader
        eyebrow="How it works"
        title="From paper deed to public NFT in four steps"
        subtitle="Wallet-based identity means no passwords and no central account database. Every step you take is signed by you."
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5 items-stretch">
        {STEPS.map((step) => (
          <div
            key={step.n}
            className="bg-white rounded-lg p-6 min-h-50 flex flex-col gap-3 shadow-[0_1px_0_rgba(10,10,10,0.04)]"
          >
            <div className="flex justify-between items-center">
              <span className="font-headline text-2xl font-extrabold text-uganda-yellow tracking-tight">
                {step.n}
              </span>
              <Icon name={step.icon} className="text-slate-400" />
            </div>
            <h3 className="text-base font-bold leading-tight">{step.title}</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{step.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Roles ---------- */

function Roles() {
  return (
    <div>
      <SectionHeader
        eyebrow="Built for everyone"
        title="Three roles, one ledger"
        subtitle="Land owners file the paperwork. Ministry officials approve. The public verifies, without an account."
      />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5 items-stretch">
        {ROLES.map((role) => (
          <RoleCard key={role.chip} {...role} />
        ))}
      </div>
    </div>
  );
}

function RoleCard({ chip, title, body, bullets, cta, to }) {
  return (
    <div className="group relative bg-white rounded-lg p-6 md:p-7 min-h-90 flex flex-col gap-4 shadow-[0_1px_0_rgba(10,10,10,0.04)] hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-28px_rgba(10,10,10,0.35)] transition-all overflow-hidden">
      <span className="absolute left-0 right-0 top-0 h-[3px] bg-uganda-yellow scale-x-0 group-hover:scale-x-100 origin-left transition-transform" />
      <span className="self-start bg-uganda-yellow/20 text-[#7a5a00] px-3 py-1 rounded-full text-[10px] font-extrabold tracking-[0.18em] uppercase">
        {chip}
      </span>
      <h3 className="text-xl font-bold">{title}</h3>
      <p className="text-slate-600 leading-relaxed">{body}</p>
      <ul className="mt-auto mb-3 space-y-2">
        {bullets.map((b) => (
          <li key={b} className="flex items-start gap-2.5 text-sm text-slate-600">
            <span className="block w-1 h-1 rounded-full bg-uganda-yellow mt-2 shrink-0" />
            {b}
          </li>
        ))}
      </ul>
      <Link
        to={to}
        className="inline-flex items-center gap-2 self-start bg-uganda-yellow text-uganda-black hover:bg-uganda-yellow-dark transition-colors px-4 py-2 rounded-md font-bold text-xs uppercase tracking-[0.12em]"
      >
        {cta}
        <Icon name="arrow_forward" className="text-[16px]" />
      </Link>
    </div>
  );
}

/* ---------- Why blockchain ---------- */

function WhyBlockchain() {
  return (
    <div className="bg-[#ECEFF2] rounded-2xl p-6 md:p-10">
      <SectionHeader
        eyebrow="Why on the blockchain"
        title="The four properties paper deeds can't deliver"
        subtitle="Land titling fails when records can be rewritten by whoever holds the filing cabinet. The ledger removes that single point of failure."
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-5 items-stretch">
        {REASONS.map((r) => (
          <div
            key={r.title}
            className="bg-white rounded-lg p-6 h-45 flex items-center gap-5 shadow-[0_1px_0_rgba(10,10,10,0.04)] overflow-hidden"
          >
            <div className="w-11 h-11 shrink-0 rounded-md bg-uganda-yellow text-uganda-black flex items-center justify-center">
              <Icon name={r.icon} className="text-[22px]" />
            </div>
            <div className="min-w-0 flex-1 sm:pr-16">
              <h3 className="text-base font-bold mb-1">{r.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{r.body}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Final CTA ---------- */

function FinalCta() {
  return (
    <div className="relative bg-uganda-black text-white rounded-2xl overflow-hidden p-8 md:p-14">
      <div
        className="absolute top-0 left-0 right-0 h-1"
        style={{
          background:
            "linear-gradient(to right, #0A0A0A 33%, #F5C518 33%, #F5C518 66%, #E03A2C 66%)",
        }}
      />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
        <div className="md:col-span-7">
          <p className="text-[11px] font-extrabold tracking-[0.22em] uppercase text-uganda-yellow mb-3">
            Ready to begin
          </p>
          <h2 className="font-headline text-3xl md:text-4xl font-extrabold mb-3 tracking-tight">
            Verify a title in seconds, or start filing your own.
          </h2>
          <p className="text-white/70 max-w-xl leading-relaxed">
            Public verification needs no account. Filing or transferring a title takes
            a MetaMask wallet and one signed message. No passwords, no paperwork upload to a portal.
          </p>
        </div>
        <div className="md:col-span-5 flex flex-col gap-3">
          <Link
            to="/verify"
            className="inline-flex items-center justify-center gap-2 bg-uganda-yellow text-uganda-black hover:bg-uganda-yellow-dark transition-colors px-6 py-4 rounded-md font-bold text-[13px] uppercase tracking-[0.12em]"
          >
            <Icon name="visibility" className="text-[18px]" />
            Verify a title (no login)
          </Link>
          <Link
            to="/login"
            className="inline-flex items-center justify-center gap-2 border border-white/30 hover:border-uganda-yellow hover:bg-uganda-yellow/10 transition-colors px-6 py-4 rounded-md font-bold text-[13px] uppercase tracking-[0.12em] text-white"
          >
            <Icon name="account_balance_wallet" className="text-[18px]" />
            Connect MetaMask
          </Link>
          <Link
            to="/search"
            className="inline-flex items-center self-start gap-2 px-2 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-white/60 hover:text-white transition-colors"
          >
            Browse the public registry
            <Icon name="swap_horiz" className="text-[16px]" />
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ---------- Shared ---------- */

function SectionHeader({ eyebrow, title, subtitle }) {
  return (
    <div className="mb-6 md:mb-8">
      <div className="flex items-center gap-3 mb-3">
        <span className="block w-7 h-0.5 bg-uganda-yellow" />
        <span className="text-[11px] font-extrabold tracking-[0.22em] uppercase text-slate-500">
          {eyebrow}
        </span>
      </div>
      <h2 className="font-headline text-2xl md:text-3xl font-extrabold tracking-tight mb-2 max-w-3xl">
        {title}
      </h2>
      {subtitle && (
        <p className="text-slate-600 max-w-2xl leading-relaxed">{subtitle}</p>
      )}
    </div>
  );
}
