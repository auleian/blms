import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { statsApi } from "../api/search.js";
import { Panel, SectionHeader, cx } from "./ui.jsx";

function StatCard({ label, value, urgent, to }) {
  const card = (
    <div
      className={cx(
        "relative bg-white rounded-lg px-6 py-6 h-full min-h-33 flex flex-col gap-3 shadow-[0_1px_0_rgba(10,10,10,0.04)] overflow-hidden transition-all",
        to && "hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-28px_rgba(10,10,10,0.35)]"
      )}
    >
      {urgent && (
        <span
          className="absolute top-3.5 right-3.5 w-2 h-2 rounded-full bg-uganda-red"
          style={{ boxShadow: "0 0 0 4px rgba(224,58,44,0.15)" }}
        />
      )}
      <span className="text-[10px] font-extrabold tracking-[0.18em] uppercase text-slate-500">
        {label}
      </span>
      <span className="font-headline text-4xl font-extrabold leading-none tracking-tight">
        {value}
      </span>
      {urgent && (
        <span className="text-[11px] font-bold tracking-[0.12em] uppercase text-uganda-red">
          Action required
        </span>
      )}
    </div>
  );
  return to ? (
    <Link to={to} className="block h-full no-underline text-near-black">
      {card}
    </Link>
  ) : card;
}

function StatSkeleton() {
  return <div className="h-33 rounded-lg bg-slate-200/80 animate-pulse" />;
}

export default function GovStatsBanner() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    statsApi.gov().then(setStats).catch(() => setStats({ error: true }));
  }, []);

  if (!stats) {
    return (
      <div className="flex flex-col gap-6 md:gap-8">
        <Panel>
          <SectionHeader
            eyebrow="Awaiting your action"
            title="Live ministry queues"
            subtitle="Counts of items still blocked on a ministry sign-off."
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatSkeleton /><StatSkeleton /><StatSkeleton />
          </div>
        </Panel>
      </div>
    );
  }
  if (stats.error) return null;

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <Panel>
        <SectionHeader
          eyebrow="Awaiting your action"
          title="Live ministry queues"
          subtitle="Counts of items still blocked on a ministry sign-off. Click any tile to open the queue."
        />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard label="Pending titles" value={stats.pending.titles}
                    urgent={stats.pending.titles > 0} to="/dashboard/pending-approvals" />
          <StatCard label="Pending compliance" value={stats.pending.transfersCompliance}
                    urgent={stats.pending.transfersCompliance > 0} to="/dashboard/pending-compliance" />
          <StatCard label="Pending commits" value={stats.pending.transfersCommit}
                    urgent={stats.pending.transfersCommit > 0} to="/dashboard/pending-commit" />
          <StatCard label="Pending subdivisions" value={stats.pending.subdivisions}
                    urgent={stats.pending.subdivisions > 0} to="/dashboard/pending-subdivisions" />
        </div>
      </Panel>

      <Panel>
        <SectionHeader
          eyebrow="Lifetime activity"
          title="Everything signed off, ever"
          subtitle="Cumulative counts since the registry went live."
        />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard label="Minted titles" value={stats.lifetime.mintedTitles} />
          <StatCard label="Rejected applications" value={stats.lifetime.rejectedTitles} />
          <StatCard label="Committed transfers" value={stats.lifetime.committedTransfers} />
          <StatCard label="Executed subdivisions" value={stats.lifetime.executedSubdivisions} />
        </div>
      </Panel>
    </div>
  );
}
