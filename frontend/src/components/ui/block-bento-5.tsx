"use client";

import { useId } from "react";
import { Card } from "@/components/ui/card";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Area, AreaChart, XAxis, YAxis } from "recharts";
import {
  ArrowUpRight,
  CheckCircle2,
  ShieldAlert,
  Zap,
} from "lucide-react";

export interface BentoTender {
  id: number;
  title: string;
  organization: string;
  source_name: string;
  source_region: string;
  url: string;
  published_date: string;
  deadline_date: string;
  business_unit: string;
  relevance_score: number;
  sectors: string[];
}

export interface BentoStats {
  total_tenders: number;
  high_relevance: number;
  by_business_unit: Record<string, number>;
  recent_crawl_logs: Array<{
    id: number;
    source_name: string;
    status: string;
    items_matched: number;
    message: string;
  }>;
}

interface Bento5Props {
  tenders: BentoTender[];
  stats: BentoStats | null;
  onSelectTender: (t: BentoTender) => void;
}

const chartConfig = {
  count: {
    label: "Tenders",
    color: "#ef4444",
  },
} satisfies ChartConfig;

export default function Bento5({ tenders, stats, onSelectTender }: Bento5Props) {
  const gradientId = useId();

  const chartData = [
    { segment: "BU1", count: stats?.by_business_unit?.BU1 ?? 0 },
    { segment: "BU2", count: stats?.by_business_unit?.BU2 ?? 0 },
    { segment: "BU3", count: stats?.by_business_unit?.BU3 ?? 0 },
    { segment: "General", count: stats?.by_business_unit?.["General Segment"] ?? 0 },
  ];

  const topTenders = tenders.slice(0, 3);
  const logs = stats?.recent_crawl_logs?.slice(0, 4) ?? [];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Live Segment Coverage */}
      <Card className="col-span-1 flex flex-col justify-between rounded-2xl border-neutral-800 bg-neutral-900/70 p-5 shadow-none lg:col-span-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-widest text-neutral-400">
              Segment Coverage
            </p>
            <div className="mt-1.5 flex items-baseline gap-2.5">
              <span className="text-3xl font-bold tracking-tight text-white">
                {stats?.total_tenders ?? 0}
              </span>
              <span className="text-xs font-medium text-red-400">
                {stats?.high_relevance ?? 0} high-relevance
              </span>
            </div>
          </div>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-500/10 text-red-500">
            <Zap className="h-4 w-4" />
          </div>
        </div>

        <div className="mt-4">
          <ChartContainer config={chartConfig} className="h-[155px] w-full">
            <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity={0.32} />
                  <stop offset="100%" stopColor="#ef4444" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="segment"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                tick={{ fill: "#737373", fontSize: 11 }}
              />
              <YAxis
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                width={22}
                tick={{ fill: "#525252", fontSize: 11 }}
              />
              <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
              <Area
                type="monotone"
                dataKey="count"
                stroke="#ef4444"
                strokeWidth={2}
                fill={`url(#${gradientId})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ChartContainer>
        </div>
      </Card>

      {/* Middle: Top Matched Tenders */}
      <Card className="col-span-1 flex flex-col justify-between rounded-2xl border-neutral-800 bg-neutral-900/70 p-5 shadow-none lg:col-span-4">
        <p className="text-[11px] font-medium uppercase tracking-widest text-neutral-400">
          Top Matches
        </p>

        <div className="mt-3 space-y-2">
          {topTenders.length === 0 ? (
            <p className="py-10 text-center text-xs text-neutral-500">
              No tenders yet. Run Live Crawl.
            </p>
          ) : (
            topTenders.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTender(t)}
                className="group flex w-full items-center justify-between gap-3 rounded-xl border border-neutral-800/80 bg-neutral-950/60 p-3 text-left transition hover:border-red-500/40 hover:bg-neutral-900"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-neutral-100">
                    {t.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-neutral-500">
                    {t.organization || t.source_name}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="rounded-md bg-red-500/15 px-2 py-0.5 text-[11px] font-semibold text-red-400">
                    {t.relevance_score}%
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-neutral-600 group-hover:text-red-400" />
                </div>
              </button>
            ))
          )}
        </div>
      </Card>

      {/* Right: Portal Status */}
      <Card className="col-span-1 flex flex-col justify-between rounded-2xl border-neutral-800 bg-neutral-900/70 p-5 shadow-none lg:col-span-3">
        <p className="text-[11px] font-medium uppercase tracking-widest text-neutral-400">
          Portals
        </p>

        <div className="mt-3 space-y-2">
          {logs.length === 0 ? (
            <p className="py-10 text-center text-xs text-neutral-500">
              No crawl logs yet.
            </p>
          ) : (
            logs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-neutral-800/80 bg-neutral-950/60 px-3 py-2.5 text-xs"
              >
                <span className="truncate text-neutral-300">{log.source_name}</span>
                {log.status === "success" || log.status === "imported" ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                )}
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
