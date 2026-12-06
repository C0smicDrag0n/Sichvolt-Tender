"use client";

import React, { useCallback, useEffect, useState } from "react";
import Bento5, { BentoStats, BentoTender } from "@/components/ui/block-bento-5";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  FileUp,
  Globe,
  Languages,
  Layers,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
  User,
  Zap,
} from "lucide-react";

const API_BASE =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
    ? "http://127.0.0.1:8000"
    : "";

interface Tender extends BentoTender {
  external_id: string;
  estimated_value: string;
  currency: string;
  description: string;
  matched_series: string[];
  matched_keywords: string[];
  status: string;
  ingest_type: string;
}

type NavTab = "overview" | "tenders" | "portals" | "profile";

const SECTORS = ["ALL", "Power", "Mining", "Ports", "Railways", "Infrastructure", "Heavy Industries"];
const REGIONS = ["ALL", "India Gov & PSU", "International", "Private / EPC"];

export default function SichVoltDashboard() {
  // Demo Auth State
  const [user, setUser] = useState<{ name: string; email: string } | null>(null);
  const [emailInput, setEmailInput] = useState("admin@sichvolt.com");
  const [passInput, setPassInput] = useState("sichvolt2026");

  // Navigation
  const [activeTab, setActiveTab] = useState<NavTab>("overview");

  // Data State
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [stats, setStats] = useState<BentoStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [crawling, setCrawling] = useState(false);
  const [crawlMsg, setCrawlMsg] = useState<string | null>(null);

  // Filters
  const [buFilter, setBuFilter] = useState("ALL");
  const [sectorFilter, setSectorFilter] = useState("ALL");
  const [regionFilter, setRegionFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  // Modal & Translation
  const [selectedTender, setSelectedTender] = useState<Tender | null>(null);
  const [translatedTitle, setTranslatedTitle] = useState<string | null>(null);
  const [translatedDesc, setTranslatedDesc] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);

  // Import
  const [importRegion, setImportRegion] = useState("India Gov & PSU");
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("sichvolt_demo_user");
    if (saved) {
      try {
        setUser(JSON.parse(saved));
      } catch {
        // ignore
      }
    }
  }, []);

  const handleDemoLogin = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const demoUser = { name: "SichVolt Demo", email: emailInput || "admin@sichvolt.com" };
    localStorage.setItem("sichvolt_demo_user", JSON.stringify(demoUser));
    setUser(demoUser);
  };

  const handleLogout = () => {
    localStorage.removeItem("sichvolt_demo_user");
    setUser(null);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (buFilter !== "ALL") params.set("business_unit", buFilter);
      if (sectorFilter !== "ALL") params.set("sector", sectorFilter);
      if (regionFilter !== "ALL") params.set("region", regionFilter);
      if (search.trim()) params.set("search", search.trim());

      const [tRes, sRes] = await Promise.all([
        fetch(`${API_BASE}/api/tenders?${params.toString()}`),
        fetch(`${API_BASE}/api/stats`),
      ]);
      const tData = await tRes.json();
      const sData = await sRes.json();
      setTenders(tData.tenders || []);
      setStats(sData);
    } catch (err) {
      console.error("Failed to fetch dashboard data:", err);
    } finally {
      setLoading(false);
    }
  }, [buFilter, sectorFilter, regionFilter, search]);

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [user, fetchData]);

  const handleRunCrawl = async () => {
    setCrawling(true);
    setCrawlMsg("Crawling EU TED & World Bank procurement portals...");
    try {
      const res = await fetch(`${API_BASE}/api/crawl`, { method: "POST" });
      const data = await res.json();
      setCrawlMsg(`Crawl complete: ${data.total_found} tenders scanned, ${data.total_matched} matched.`);
      await fetchData();
    } catch {
      setCrawlMsg("Crawl failed. Check backend connection.");
    } finally {
      setCrawling(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("region", importRegion);
      const res = await fetch(`${API_BASE}/api/import`, { method: "POST", body: form });
      const data = await res.json();
      setCrawlMsg(`Imported ${data.total} item(s) (${data.matched} matched).`);
      await fetchData();
    } catch {
      setCrawlMsg("Import failed.");
    } finally {
      setImporting(false);
    }
  };

  const openTenderModal = (t: Tender) => {
    setSelectedTender(t);
    setTranslatedTitle(null);
    setTranslatedDesc(null);
  };

  const handleTranslate = async () => {
    if (!selectedTender) return;
    setTranslating(true);
    try {
      const [tRes, dRes] = await Promise.all([
        fetch(`${API_BASE}/api/translate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: selectedTender.title, target_lang: "en" }),
        }),
        selectedTender.description
          ? fetch(`${API_BASE}/api/translate`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ text: selectedTender.description, target_lang: "en" }),
            })
          : Promise.resolve(null),
      ]);
      const tData = await tRes.json();
      setTranslatedTitle(tData.translated_text || selectedTender.title);
      if (dRes) {
        const dData = await dRes.json();
        setTranslatedDesc(dData.translated_text || selectedTender.description);
      }
    } catch {
      setTranslatedTitle("Translation unavailable.");
    } finally {
      setTranslating(false);
    }
  };

  // Demo Login Gate
  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-950 px-4 text-neutral-100">
        <div className="w-full max-w-sm space-y-6 rounded-2xl border border-neutral-800 bg-neutral-900/70 p-7 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-600 text-white">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white">SichVolt Tender Intelligence</h1>
              <p className="text-xs text-neutral-400">Sign in to access live tenders</p>
            </div>
          </div>

          <form onSubmit={handleDemoLogin} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs text-neutral-400">Email</label>
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-white focus:border-red-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-neutral-400">Password</label>
              <input
                type="password"
                value={passInput}
                onChange={(e) => setPassInput(e.target.value)}
                className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-white focus:border-red-500 focus:outline-none"
                required
              />
            </div>
            <Button type="submit" className="w-full bg-red-600 text-white hover:bg-red-500">
              Sign In as Demo User
            </Button>
          </form>

          <p className="text-center text-[11px] text-neutral-500">
            Demo credentials pre-filled · SICHVOLT India Pvt. Ltd.
          </p>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "tenders", label: "All Tenders", icon: FileText },
    { id: "portals", label: "Portals & Import", icon: Globe },
    { id: "profile", label: "SichVolt Profile", icon: Layers },
  ];

  return (
    <div className="flex h-screen overflow-hidden bg-neutral-950 text-neutral-100">
      {/* Left Sidebar Navigation (Fixed, Non-Scrollable) */}
      <aside className="hidden h-screen w-56 shrink-0 flex-col justify-between border-r border-neutral-800/80 bg-neutral-950 p-4 md:flex">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600 text-white">
              <Zap className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-white">SichVolt</span>
          </div>

          <nav className="space-y-1">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                  activeTab === id
                    ? "bg-red-500/15 text-red-400"
                    : "text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="space-y-2 border-t border-neutral-800/80 pt-4">
          <div className="flex items-center gap-2 px-2 text-xs text-neutral-400">
            <User className="h-3.5 w-3.5 text-neutral-500" />
            <span className="truncate">{user.email}</span>
          </div>
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-neutral-500 hover:bg-neutral-900 hover:text-red-400"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area (Scrollable) */}
      <div className="h-screen flex-1 min-w-0 overflow-y-auto">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-neutral-800/80 bg-neutral-950/85 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-semibold text-white capitalize">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleRunCrawl}
              disabled={crawling}
              className="bg-red-600 text-white hover:bg-red-500"
            >
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${crawling ? "animate-spin" : ""}`} />
              {crawling ? "Crawling..." : "Run Live Crawl"}
            </Button>
          </div>
        </header>

        {/* Mobile Nav */}
        <div className="flex gap-1 overflow-x-auto border-b border-neutral-800 px-4 py-2 md:hidden">
          {navItems.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium ${
                activeTab === id ? "bg-red-500/15 text-red-400" : "text-neutral-400"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
          {crawlMsg && (
            <div className="flex items-center justify-between rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
              <span>{crawlMsg}</span>
              <button onClick={() => setCrawlMsg(null)} className="underline">Dismiss</button>
            </div>
          )}

          {activeTab === "overview" && (
            <>
              <Bento5
                tenders={tenders}
                stats={stats}
                onSelectTender={(t) => openTenderModal(t as Tender)}
              />
              <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-neutral-500" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search tenders, IEC 60309, shore power..."
                    className="w-full rounded-lg border border-neutral-800 bg-neutral-950 pl-8 pr-3 py-1.5 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-red-500/60 focus:outline-none"
                  />
                </div>
                <select
                  value={buFilter}
                  onChange={(e) => setBuFilter(e.target.value)}
                  className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs text-neutral-300"
                >
                  <option value="ALL">All Units</option>
                  <option value="BU1">BU1: Plugs & Sockets</option>
                  <option value="BU2">BU2: SS Enclosures</option>
                  <option value="BU3">BU3: Hazardous LED</option>
                </select>
                <select
                  value={sectorFilter}
                  onChange={(e) => setSectorFilter(e.target.value)}
                  className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs text-neutral-300"
                >
                  {SECTORS.map((s) => (
                    <option key={s} value={s}>{s === "ALL" ? "All Sectors" : s}</option>
                  ))}
                </select>
                <select
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value)}
                  className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs text-neutral-300"
                >
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>{r === "ALL" ? "All Regions" : r}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-medium uppercase tracking-widest text-neutral-400">
                    Recent Live Tenders
                  </h2>
                  <button
                    onClick={() => setActiveTab("tenders")}
                    className="text-xs text-red-400 hover:underline"
                  >
                    View all ({tenders.length})
                  </button>
                </div>
                {tenders.slice(0, 5).map((t) => (
                  <div
                    key={t.id}
                    onClick={() => openTenderModal(t)}
                    className="group flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-neutral-800/80 bg-neutral-900/50 px-4 py-3 transition hover:border-red-500/40"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 text-[11px] text-neutral-500">
                        <span className="rounded bg-red-500/15 px-1.5 py-0.5 font-medium text-red-400">
                          {t.business_unit}
                        </span>
                        <span>{t.organization}</span>
                      </div>
                      <h3 className="truncate text-sm font-medium text-neutral-100">{t.title}</h3>
                    </div>
                    <span className="shrink-0 rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-semibold text-red-400">
                      {t.relevance_score}%
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeTab === "tenders" && (
            <>
              <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-neutral-500" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search tenders, IEC 60309, shore power..."
                    className="w-full rounded-lg border border-neutral-800 bg-neutral-950 pl-8 pr-3 py-1.5 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-red-500/60 focus:outline-none"
                  />
                </div>
                <select
                  value={buFilter}
                  onChange={(e) => setBuFilter(e.target.value)}
                  className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs text-neutral-300"
                >
                  <option value="ALL">All Units</option>
                  <option value="BU1">BU1: Plugs & Sockets</option>
                  <option value="BU2">BU2: SS Enclosures</option>
                  <option value="BU3">BU3: Hazardous LED</option>
                </select>
                <select
                  value={sectorFilter}
                  onChange={(e) => setSectorFilter(e.target.value)}
                  className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs text-neutral-300"
                >
                  {SECTORS.map((s) => (
                    <option key={s} value={s}>{s === "ALL" ? "All Sectors" : s}</option>
                  ))}
                </select>
                <select
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value)}
                  className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs text-neutral-300"
                >
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>{r === "ALL" ? "All Regions" : r}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                {loading ? (
                  <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-10 text-center text-xs text-neutral-500">
                    Loading live tenders...
                  </div>
                ) : tenders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-neutral-800 p-10 text-center text-xs text-neutral-500">
                    No tenders match the current filters.
                  </div>
                ) : (
                  tenders.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => openTenderModal(t)}
                      className="group flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-neutral-800/80 bg-neutral-900/50 px-4 py-3 transition hover:border-red-500/40"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-[11px] text-neutral-500">
                          <span className="rounded bg-red-500/15 px-1.5 py-0.5 font-medium text-red-400">
                            {t.business_unit}
                          </span>
                          <span>{t.organization}</span>
                          <span>·</span>
                          <span>{t.source_region}</span>
                        </div>
                        <h3 className="truncate text-sm font-medium text-neutral-100">{t.title}</h3>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-semibold text-red-400">
                          {t.relevance_score}%
                        </span>
                        {t.url && (
                          <a
                            href={t.url}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-neutral-500 hover:text-red-400"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {activeTab === "portals" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-5 space-y-3">
                <h2 className="text-sm font-semibold text-white">Portal & Crawler Status</h2>
                <div className="space-y-2">
                  {stats?.recent_crawl_logs?.map((log) => (
                    <div key={log.id} className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-950/60 p-3 text-xs">
                      <div>
                        <p className="font-medium text-neutral-200">{log.source_name}</p>
                        <p className="text-neutral-500">{log.message}</p>
                      </div>
                      {log.status === "success" || log.status === "imported" ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-5 space-y-4">
                <h2 className="text-sm font-semibold text-white">Import Portal Export (CSV / PDF)</h2>
                <p className="text-xs text-neutral-400">
                  For CAPTCHA-gated portals (GeM, CPPP/eProcure, IREPS), upload exported CSV lists or tender PDFs here.
                </p>
                <select
                  value={importRegion}
                  onChange={(e) => setImportRegion(e.target.value)}
                  className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-neutral-200"
                >
                  <option value="India Gov & PSU">India Gov & PSU</option>
                  <option value="International">International</option>
                  <option value="Private / EPC">Private / EPC</option>
                </select>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-700 bg-neutral-950/60 p-6 text-xs text-neutral-300 hover:border-red-500/50">
                  <FileUp className="h-4 w-4 text-red-500" />
                  <span>{importing ? "Importing..." : "Choose CSV or PDF file"}</span>
                  <input type="file" accept=".csv,.pdf" disabled={importing} onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
            </div>
          )}

          {activeTab === "profile" && (
            <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6 space-y-4">
              <h2 className="text-sm font-semibold text-white">SICHVOLT India Private Limited — Product Segments</h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
                <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-4 space-y-1.5">
                  <span className="font-semibold text-red-400">BU1: Industrial Plugs & Sockets</span>
                  <p className="text-neutral-400">6100/1 (16A–125A LV), 6100/2 (200A–500A LV Shore Power), 6100/3 (7.2kV & 12kV MV). IEC 60309, 62613, 80005.</p>
                </div>
                <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-4 space-y-1.5">
                  <span className="font-semibold text-red-400">BU2: SS Enclosure Systems</span>
                  <p className="text-neutral-400">9100/1 (IP66/IP67 Safe-Area, 24 sizes), 9100/2 (Ex e), 9100/3 (Ex i). ATEX, IECEx, PESO, CMRI, BIS, CE.</p>
                </div>
                <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-4 space-y-1.5">
                  <span className="font-semibold text-red-400">BU3: Industrial LED Lighting</span>
                  <p className="text-neutral-400">3100/1 Hazardous-Area LED (25W–100W, Zone 1 & 2, zero-welding SS enclosure). ATEX, IECEx, PESO, CE.</p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Tender Detail Modal with Translate */}
      {selectedTender && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs" onClick={() => setSelectedTender(null)}>
          <div className="w-full max-w-xl space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-base font-semibold text-white">
                {translatedTitle || selectedTender.title}
              </h2>
              <button onClick={() => setSelectedTender(null)} className="text-sm text-neutral-500 hover:text-white">✕</button>
            </div>

            <div className="space-y-1 text-xs text-neutral-400">
              <p><strong className="text-neutral-200">Organization:</strong> {selectedTender.organization}</p>
              <p><strong className="text-neutral-200">Source:</strong> {selectedTender.source_name} ({selectedTender.source_region})</p>
              <p><strong className="text-neutral-200">Deadline:</strong> {selectedTender.deadline_date}</p>
              <p><strong className="text-neutral-200">Matched Series:</strong> {selectedTender.matched_series?.join(", ") || "General Segment"}</p>
            </div>

            <p className="text-xs leading-relaxed text-neutral-300">
              {translatedDesc || selectedTender.description || "No additional summary available."}
            </p>

            <div className="flex items-center justify-between pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleTranslate}
                disabled={translating}
                className="border-neutral-700 bg-neutral-950 text-neutral-200 hover:bg-neutral-800"
              >
                <Languages className="mr-1.5 h-3.5 w-3.5 text-red-400" />
                {translating ? "Translating..." : translatedTitle ? "Translated to English" : "Translate to English"}
              </Button>

              {selectedTender.url && (
                <a
                  href={selectedTender.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500"
                >
                  Apply / View Notice <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
