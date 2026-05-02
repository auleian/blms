import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import GovStatsBanner from "../components/GovStatsBanner.jsx";
import { Container, Icon } from "../components/ui.jsx";

function shorten(addr) {
  if (!addr) return "";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

const FLAG_SHEEN =
  "linear-gradient(to right, #0A0A0A 33%, #F5C518 33%, #F5C518 66%, #E03A2C 66%)";

const LO_GROUPS = [
  {
    eyebrow: "Title management",
    title: "Your land titles",
    subtitle: "Register new parcels and review the deeds you hold today.",
    icon: "description",
    items: [
      { title: "Register a new title", body: "Submit your parcel details and supporting deed for ministry review.",
        cta: "Start application", to: "/dashboard/create-title" },
      { title: "My titles", body: "See your draft, rejected, and minted land titles.",
        cta: "View my titles", to: "/dashboard/my-titles" },
    ],
  },
  {
    eyebrow: "Transfers",
    title: "Sell or receive a title",
    subtitle: "Move ownership of a minted title to another wallet. Six-step funnel: seller → buyer → compliance officer → kin quorum → owner final-confirm → committing officer.",
    icon: "swap_horiz",
    items: [
      { title: "Initiate transfer", body: "Sell or hand over one of your minted titles to another wallet.",
        cta: "Start transfer", to: "/dashboard/transfers/new" },
      { title: "My transfers", body: "Track sales you initiated, inbound transfers awaiting your approval, and transfers waiting on your final confirmation.",
        cta: "View transfers", to: "/dashboard/transfers" },
    ],
  },
  {
    eyebrow: "Subdivisions",
    title: "Split a parcel",
    subtitle: "Carve a sub-parcel off one of your titles and mint it as its own NFT.",
    icon: "call_split",
    items: [
      { title: "Subdivide a parcel", body: "Carve a sub-parcel off one of your titles and sell just that portion.",
        cta: "Start subdivision", to: "/dashboard/subdivisions/new" },
      { title: "My subdivisions", body: "Track subdivisions you initiated or are part of as a buyer.",
        cta: "View subdivisions", to: "/dashboard/subdivisions" },
    ],
  },
  {
    eyebrow: "Trusted network",
    title: "Your kin",
    subtitle: "Family and witnesses consulted at step 4 of every sale. Threshold: max(5, 75% of N).",
    icon: "groups",
    items: [
      { title: "My kin", body: "Add or remove the family members and trusted witnesses tied to your land.",
        cta: "Manage kin", to: "/dashboard/kin" },
    ],
  },
];

const GOV_GROUPS = [
  {
    eyebrow: "Pending queues",
    title: "Items awaiting your decision",
    subtitle: "Applications and transactions that are blocked on a ministry sign-off.",
    icon: "gavel",
    items: [
      { title: "Pending title approvals", body: "Review draft titles waiting on a ministry sign-off.",
        cta: "Open queue", to: "/dashboard/pending-approvals" },
      { title: "Pending compliance (transfers)", body: "Step 3 — confirm fees paid and constraints clear before kin notification.",
        cta: "Open queue", to: "/dashboard/pending-compliance" },
      { title: "Pending commit (transfers)", body: "Step 6 — final co-sign on a locked transfer package.",
        cta: "Open queue", to: "/dashboard/pending-commit" },
      { title: "Pending subdivisions", body: "Subdivisions waiting on ministry sign-off.",
        cta: "Open queue", to: "/dashboard/pending-subdivisions" },
    ],
  },
  {
    eyebrow: "Personal records",
    title: "Records under your wallet",
    subtitle: "Titles and transfers tied to your wallet personally, separate from your ministry duties.",
    icon: "description",
    items: [
      { title: "My titles", body: "Any parcels held under your wallet (rare for officials).",
        cta: "View my titles", to: "/dashboard/my-titles" },
      { title: "My transfers", body: "Transfers where your wallet is buyer or seller.",
        cta: "View transfers", to: "/dashboard/transfers" },
    ],
  },
];

export default function Dashboard() {
  const { user } = useAuth();
  const isGov = user?.role === "GOV_OFFICIAL";
  const groups = isGov ? GOV_GROUPS : LO_GROUPS;

  return (
    <Container className="py-10 md:py-16">
      <HeroHeader user={user} isGov={isGov} />

      {isGov && (
        <div className="mt-10 md:mt-14">
          <GovStatsBanner />
        </div>
      )}

      <div className="flex flex-col gap-6 md:gap-8 mt-10 md:mt-14">
        {groups.map((group) => (
          <SectionPanel key={group.eyebrow} group={group} />
        ))}
      </div>
    </Container>
  );
}

function SectionPanel({ group }) {
  return (
    <div className="bg-[#ECEFF2] rounded-2xl p-6 md:p-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5 md:mb-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <span className="block w-7 h-0.5 bg-uganda-yellow" />
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-[0.22em] uppercase text-slate-500">
              <Icon name={group.icon} className="text-[16px]" />
              {group.eyebrow}
            </span>
          </div>
          <h2 className="font-headline text-2xl md:text-[1.6rem] font-extrabold tracking-tight mb-1">
            {group.title}
          </h2>
          <p className="text-slate-600 max-w-2xl">{group.subtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5 items-stretch">
        {group.items.map((item) => (
          <ActionCard key={item.title} {...item} />
        ))}
      </div>
    </div>
  );
}

function HeroHeader({ user, isGov }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12 items-stretch">
      <div className="md:col-span-7">
        <div className="flex flex-wrap items-center gap-3 mb-5">
          <span className="inline-flex items-center gap-1.5 bg-uganda-yellow text-uganda-black px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-[0.18em]">
            <Icon name="verified" className="text-[14px]" />
            {isGov ? "Ministry Console" : "Verified Citizen"}
          </span>
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">
            Wakiso District · Registry Division
          </span>
        </div>

        <h1 className="font-headline text-4xl md:text-5xl font-extrabold tracking-tight mb-2">
          {isGov ? "Ministry Operations" : "Citizen Dashboard"}
        </h1>
        <p className="text-uganda-red font-bold uppercase tracking-[0.2em] text-xs mb-4">
          Ministry of Lands, Housing &amp; Urban Development
        </p>
        <p className="text-slate-600 max-w-xl leading-relaxed">
          {isGov
            ? "Triage applications, audit transfers, and approve subdivisions. Every action you take is anchored to the public ledger."
            : "Register parcels, initiate transfers, and track subdivisions. Every record you create is mirrored on the blockchain and visible to the public."}
        </p>
      </div>

      <div className="md:col-span-5">
        <div className="relative h-full bg-uganda-black text-white rounded-xl overflow-hidden p-6 md:p-8 shadow-2xl flex flex-col justify-between min-h-60">
          <div
            className="absolute top-0 left-0 right-0 h-1"
            style={{ background: FLAG_SHEEN }}
            aria-hidden="true"
          />
          <div>
            <p className="text-[10px] font-extrabold tracking-[0.22em] uppercase text-white/55 mb-5">
              Registered Proprietor
            </p>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-md bg-white/[0.06] border border-white/20 flex items-center justify-center">
                <Icon name="shield" className="text-uganda-yellow" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-sm font-semibold">{shorten(user?.walletAddress)}</p>
                <p className="text-[11px] tracking-[0.12em] uppercase text-white/55">
                  Role · {user?.role?.replace("_", " ") ?? "User"}
                </p>
              </div>
            </div>
          </div>

          <Link
            to={isGov ? "/dashboard/pending-approvals" : "/dashboard/my-titles"}
            className="mt-5 w-full inline-flex items-center justify-center gap-2 bg-uganda-yellow text-uganda-black hover:bg-uganda-yellow-dark transition-colors px-4 py-3 rounded-md font-bold text-xs uppercase tracking-[0.15em]"
          >
            {isGov ? "Open approval queue" : "View my titles"}
            <Icon name="arrow_forward" className="text-[16px]" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function ActionCard({ title, body, cta, to }) {
  return (
    <Link
      to={to}
      className="group relative flex flex-col bg-white rounded-lg p-6 md:p-7 min-h-50 overflow-hidden text-near-black no-underline shadow-[0_1px_0_rgba(10,10,10,0.04)] hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-28px_rgba(10,10,10,0.35)] transition-all"
    >
      <span className="absolute left-0 top-0 bottom-0 w-1 bg-uganda-yellow scale-y-0 group-hover:scale-y-100 origin-top transition-transform" />
      <h3 className="font-headline text-xl font-bold mb-2">{title}</h3>
      <p className="text-slate-600 leading-relaxed mb-6">{body}</p>
      <div className="mt-auto flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-near-black">
        <span>{cta}</span>
        <Icon name="arrow_forward" className="text-[16px]" />
      </div>
    </Link>
  );
}
