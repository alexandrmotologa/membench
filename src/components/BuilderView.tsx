"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  exportScenarioJsonl,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_EVENTS,
  MAX_IMPORT_PROBES,
  runAllEnginesAtDay,
  SCENARIOS,
  type MutationKind,
  type ProbeKind,
  type Scenario,
  type TimelineEvent,
} from "@/core";
import { parseScenarioImport } from "@/core/importer";
import {
  clearCustomScenarios,
  loadCustomScenarios,
  saveCustomScenarios,
} from "./storage";
import { triggerTextDownload } from "./download";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";

const STARTER_CUSTOM: Scenario = {
  id: "custom-vendor-timeline",
  title: "Custom Vendor SLA Timeline",
  domain: "Procurement Ops",
  description: "Editable custom scenario demonstrating supersession and retraction.",
  seed: 19,
  milestones: [5, 25, 60, 90],
  events: [
    {
      id: "cust-ev-1",
      day: 5,
      recordedDay: 5,
      sessionId: "M-01",
      kind: "ADD",
      subject: "Northstar",
      predicate: "region",
      value: "us-east-1",
      text: "Confirmed primary cloud deployment region for Northstar analytics cluster is us-east-1 with multi-AZ failover enabled.",
    },
    {
      id: "cust-ev-2",
      day: 25,
      recordedDay: 25,
      sessionId: "M-02",
      kind: "SUPERSEDE",
      subject: "Northstar",
      predicate: "region",
      value: "eu-central-1",
      text: "Region switched to eu-central-1.",
    },
    {
      id: "cust-ev-3",
      day: 42,
      recordedDay: 42,
      sessionId: "M-03",
      kind: "ADD",
      subject: "Northstar",
      predicate: "temp_waiver",
      value: "WAIV-330",
      exactCode: true,
      text: "Granted temporary compliance waiver code WAIV-330 for staging telemetry export.",
    },
    {
      id: "cust-ev-4",
      day: 60,
      recordedDay: 60,
      sessionId: "M-04",
      kind: "RETRACT",
      subject: "Northstar",
      predicate: "temp_waiver",
      text: "Revoked temporary compliance waiver immediately.",
    },
  ],
  probes: [
    {
      id: "cust-p-1",
      kind: "current",
      label: "Current Region",
      question: "What is Northstar primary cloud deployment region?",
      subject: "Northstar",
      predicate: "region",
      minAsOfDay: 5,
    },
    {
      id: "cust-p-2",
      kind: "historical",
      label: "Day 10 Region",
      question: "What deployment region was active for Northstar on Day 10?",
      subject: "Northstar",
      predicate: "region",
      targetDay: 10,
      minAsOfDay: 25,
    },
    {
      id: "cust-p-3",
      kind: "abstention",
      label: "Revoked Waiver",
      question: "What active compliance waiver code does Northstar hold?",
      subject: "Northstar",
      predicate: "temp_waiver",
      minAsOfDay: 60,
    },
  ],
};

export function BuilderView() {
  const [scenario, setScenario] = useState<Scenario>(STARTER_CUSTOM);
  const [importText, setImportText] = useState("");
  const [status, setStatus] = useState<{ kind: "ok" | "error"; message: string } | null>(
    null,
  );
  const [savedCount, setSavedCount] = useState(0);

  // Add-event form state
  const [evDay, setEvDay] = useState(70);
  const [evKind, setEvKind] = useState<MutationKind>("SUPERSEDE");
  const [evSubject, setEvSubject] = useState("Northstar");
  const [evPredicate, setEvPredicate] = useState("region");
  const [evValue, setEvValue] = useState("eu-west-3");
  const [evAliasTarget, setEvAliasTarget] = useState("");
  const [evText, setEvText] = useState("Moved deployment region to eu-west-3.");
  const idSeqRef = useRef(1);

  const nextId = (prefix: string) => {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
    }
    const seq = idSeqRef.current;
    idSeqRef.current += 1;
    return `${prefix}-${Date.now()}-${seq}`;
  };

  // Add-probe form state
  const [prKind, setPrKind] = useState<ProbeKind>("current");
  const [prLabel, setPrLabel] = useState("Check Region");
  const [prSubject, setPrSubject] = useState("Northstar");
  const [prPredicate, setPrPredicate] = useState("region");
  const [prTargetDay, setPrTargetDay] = useState(15);

  useEffect(() => {
    setSavedCount(loadCustomScenarios().length);
  }, []);

  const liveResults = useMemo(
    () => runAllEnginesAtDay(scenario, 90),
    [scenario],
  );

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (scenario.events.length >= MAX_IMPORT_EVENTS) {
      setStatus({
        kind: "error",
        message: `Cannot exceed ${MAX_IMPORT_EVENTS} events per timeline.`,
      });
      return;
    }
    const needsValue = evKind !== "RETRACT" && evKind !== "CHATTER";
    const trimmedVal = evValue.trim();
    if (needsValue && !trimmedVal) {
      setStatus({
        kind: "error",
        message: `Value is required for ${evKind} events.`,
      });
      return;
    }
    const cleanDay = Math.max(1, Math.min(90, Math.round(evDay)));
    const newEvent: TimelineEvent = {
      id: nextId("cust-ev"),
      day: cleanDay,
      recordedDay: cleanDay,
      sessionId: `M-${String(scenario.events.length + 1).padStart(2, "0")}`,
      kind: evKind,
      subject: evSubject.trim() || "Entity",
      predicate: evPredicate.trim() || "attribute",
      value: needsValue ? trimmedVal : undefined,
      aliasOfEventId:
        evKind === "ALIAS_CORRECTION" && evAliasTarget ? evAliasTarget : undefined,
      text: evText.trim() || `${evKind} ${evSubject}.${evPredicate}`,
    };
    setScenario((prev) => ({
      ...prev,
      events: [...prev.events, newEvent].sort((a, b) => a.day - b.day),
    }));
    setStatus({ kind: "ok", message: `Added ${newEvent.kind} event on Day ${cleanDay}.` });
  };

  const handleRemoveEvent = (id: string) => {
    if (scenario.events.length <= 1) {
      setStatus({ kind: "error", message: "Timeline must retain at least 1 event." });
      return;
    }
    setScenario((prev) => ({
      ...prev,
      events: prev.events.filter((ev) => ev.id !== id),
    }));
  };

  const handleAddProbe = (e: React.FormEvent) => {
    e.preventDefault();
    if (scenario.probes.length >= MAX_IMPORT_PROBES) {
      setStatus({
        kind: "error",
        message: `Cannot exceed ${MAX_IMPORT_PROBES} probes per timeline.`,
      });
      return;
    }
    const target =
      prKind === "historical"
        ? Math.max(1, Math.min(90, Math.round(prTargetDay)))
        : undefined;
    setScenario((prev) => ({
      ...prev,
      probes: [
        ...prev.probes,
        {
          id: nextId("cust-p"),
          kind: prKind,
          label: prLabel.trim() || "Custom Probe",
          question: `What is ${prSubject}.${prPredicate}${target ? ` on Day ${target}` : ""}?`,
          subject: prSubject.trim() || "Entity",
          predicate: prPredicate.trim() || "attribute",
          targetDay: target,
          minAsOfDay: 1,
        },
      ],
    }));
    setStatus({ kind: "ok", message: `Added ${prKind} probe "${prLabel}".` });
  };

  const handleImport = () => {
    const parsed = parseScenarioImport(importText);
    if (!parsed.ok) {
      setStatus({ kind: "error", message: parsed.error });
      return;
    }
    setScenario(parsed.scenario);
    setStatus({
      kind: "ok",
      message: `Imported "${parsed.scenario.title}" (${parsed.scenario.events.length} events, ${parsed.scenario.probes.length} probes).`,
    });
  };

  const handleSaveLocal = () => {
    const existing = loadCustomScenarios().filter((s) => s.id !== scenario.id);
    const next = [scenario, ...existing].slice(0, 10);
    saveCustomScenarios(next);
    setSavedCount(next.length);
    setStatus({
      kind: "ok",
      message: `Saved "${scenario.title}" to browser localStorage. It now appears on Timeline Theater and Scorecard.`,
    });
  };

  const handleClearLocal = () => {
    clearCustomScenarios();
    setSavedCount(0);
    setStatus({ kind: "ok", message: "Cleared saved custom timelines from localStorage." });
  };

  const handleExportJsonl = () => {
    const content = exportScenarioJsonl(
      scenario,
      liveResults.map((r) => r.scorecard),
    );
    triggerTextDownload(
      `${scenario.id}.membench.jsonl`,
      content,
      "application/x-ndjson;charset=utf-8",
    );
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="max-w-2xl">
          <h1
            className="font-display font-bold tracking-tight text-[#F1F5F9] m-0"
            style={{
              fontSize: "clamp(1.65rem, 2.6vw + 0.7rem, 2.35rem)",
              lineHeight: 1.12,
              textWrap: "balance",
            }}
          >
            Custom Timeline Builder
          </h1>
          <p className="text-sm text-[#C4D5DE] leading-relaxed m-0 mt-2 max-w-[65ch]">
            Author mutations and probes or import Zod-validated JSON / JSONL timelines (max {MAX_IMPORT_BYTES / 1024} KB, 200 events, 100 probes) to benchmark all four engines immediately.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={handleExportJsonl}
            className="focus-ring inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#243843] bg-[#0F1A20] px-3.5 py-2 text-xs font-medium text-[#F1F5F9] hover:border-[#14B8A6]/60 active:scale-[0.98] transition-all cursor-pointer min-h-[40px]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export JSONL
          </button>
          <button
            type="button"
            onClick={handleSaveLocal}
            className="focus-ring inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#14B8A6] px-3.5 py-2 text-xs font-semibold text-[#081014] hover:bg-[#2DD4BF] active:scale-[0.98] transition-all cursor-pointer min-h-[40px]"
          >
            Save to Browser
          </button>
          {savedCount > 0 && (
            <button
              type="button"
              onClick={handleClearLocal}
              className="focus-ring inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-3 py-2 text-xs font-medium text-[#FDA4AF] hover:bg-[#F43F5E]/20 active:scale-[0.98] transition-all cursor-pointer min-h-[40px]"
            >
              Clear saved ({savedCount})
            </button>
          )}
        </div>
      </section>

      {status && (
        <div
          role={status.kind === "error" ? "alert" : "status"}
          className={`rounded-xl px-4 py-3 text-xs sm:text-sm flex items-center gap-2 border ${
            status.kind === "error"
              ? "bg-[#F43F5E]/12 border-[#F43F5E]/40 text-[#FDA4AF]"
              : "bg-[#14B8A6]/12 border-[#14B8A6]/40 text-[#5EEAD4]"
          }`}
        >
          {status.kind === "error" ? (
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{status.message}</span>
        </div>
      )}

      {/* Live 4-engine snapshot for active custom scenario */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 items-stretch">
        {liveResults.map(({ scorecard, inspection }) => (
          <div key={inspection.engineId} className="surface-panel rounded-xl p-3.5">
            <p className="font-display text-sm font-semibold text-[#F1F5F9] m-0">
              {inspection.displayName}
            </p>
            <div className="grid grid-cols-4 gap-1.5 mt-2.5 text-[11px] font-mono-num">
              <div>
                <span className="block text-[#8FA8B5]">BUA</span>
                <span className="text-[#F1F5F9] font-semibold">
                  {(scorecard.bua * 100).toFixed(0)}%
                </span>
              </div>
              <div>
                <span className="block text-[#8FA8B5]">SFGR</span>
                <span
                  className={
                    scorecard.sfgr > 0 ? "text-[#FDA4AF] font-semibold" : "text-[#5EEAD4] font-semibold"
                  }
                >
                  {(scorecard.sfgr * 100).toFixed(0)}%
                </span>
              </div>
              <div>
                <span className="block text-[#8FA8B5]">PTF</span>
                <span className="text-[#F1F5F9] font-semibold">
                  {(scorecard.ptf * 100).toFixed(0)}%
                </span>
              </div>
              <div>
                <span className="block text-[#8FA8B5]">ABS</span>
                <span className="text-[#F1F5F9] font-semibold">
                  {(scorecard.abstentionAccuracy * 100).toFixed(0)}%
                </span>
              </div>
            </div>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Events + Probes list */}
        <section className="lg:col-span-7 space-y-4">
          <div className="surface-panel rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-[#F1F5F9] m-0">
                Timeline Events ({scenario.events.length})
              </h2>
              <button
                type="button"
                onClick={() => setScenario(SCENARIOS[0]!)}
                className="focus-ring whitespace-nowrap shrink-0 rounded-md border border-[#243843] bg-[#16242C] px-2.5 py-1 text-[11px] font-medium text-[#C4D5DE] hover:text-[#F1F5F9] cursor-pointer"
              >
                Load SaaS preset
              </button>
            </div>
            <div
              tabIndex={0}
              role="region"
              aria-label="Timeline events list"
              className="focus-ring space-y-2 max-h-[340px] overflow-y-auto pr-1 rounded-lg"
            >
              {scenario.events.map((ev) => (
                <div
                  key={ev.id}
                  className="surface-card rounded-lg px-3 py-2.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                      <span className="font-mono-num text-[11px] text-[#5EEAD4]">
                        Day {ev.day}
                      </span>
                      <span className="rounded bg-[#081014] border border-[#527484] px-1.5 py-0.5 font-mono-num text-[10px] text-[#C4D5DE]">
                        {ev.kind}
                      </span>
                      <span className="font-mono-num text-[11px] text-[#8FA8B5]">
                        {ev.subject}.{ev.predicate}
                      </span>
                    </div>
                    <p className="text-xs text-[#F1F5F9] m-0 break-words">
                      {ev.value ? `${ev.value} · ` : ""}
                      <span className="text-[#8FA8B5]">{ev.text}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveEvent(ev.id)}
                    aria-label={`Remove event ${ev.id}`}
                    className="focus-ring inline-flex items-center justify-center w-8 h-8 rounded-md text-[#8FA8B5] hover:text-[#FDA4AF] hover:bg-[#F43F5E]/15 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-panel rounded-2xl p-4 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#F1F5F9] m-0">
              JSON / JSONL Import
            </h2>
            <label htmlFor="jsonl-import-box" className="block text-xs text-[#8FA8B5]">
              Paste a `.membench.jsonl` corpus or scenario JSON object:
            </label>
            <textarea
              id="jsonl-import-box"
              rows={5}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='{"type":"meta","id":"my-test","title":"My Timeline"}'
              className="focus-ring w-full rounded-lg bg-[#081014] border border-[#527484] p-3 font-mono-num text-xs text-[#F1F5F9] placeholder:text-[#5F7887]"
            />
            <button
              type="button"
              onClick={handleImport}
              className="focus-ring inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#16242C] border border-[#243843] px-4 py-2 text-xs font-semibold text-[#F1F5F9] hover:border-[#14B8A6]/60 active:scale-[0.98] transition-all cursor-pointer min-h-[40px]"
            >
              <Upload className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              Validate & Import
            </button>
          </div>
        </section>

        {/* Right: Add Event & Probe forms */}
        <section className="lg:col-span-5 space-y-4">
          <form onSubmit={handleAddEvent} className="surface-panel rounded-2xl p-4 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#F1F5F9] m-0">
              Append Mutation Event
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-[#C4D5DE]">
                <span className="block mb-1">Day (1-90)</span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={evDay}
                  onChange={(e) => setEvDay(Number(e.target.value))}
                  className="focus-ring w-full rounded-md bg-[#081014] border border-[#527484] px-2.5 py-2 text-xs font-mono-num text-[#F1F5F9]"
                />
              </label>
              <label className="block text-xs text-[#C4D5DE]">
                <span className="block mb-1">Mutation Kind</span>
                <select
                  value={evKind}
                  onChange={(e) => setEvKind(e.target.value as MutationKind)}
                  className="focus-ring w-full rounded-md bg-[#081014] border border-[#527484] px-2.5 py-2 text-xs text-[#F1F5F9]"
                >
                  <option value="ADD">ADD</option>
                  <option value="SUPERSEDE">SUPERSEDE</option>
                  <option value="RETRACT">RETRACT</option>
                  <option value="ALIAS_CORRECTION">ALIAS_CORRECTION</option>
                  <option value="CHATTER">CHATTER</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-[#C4D5DE]">
                <span className="block mb-1">Subject</span>
                <input
                  type="text"
                  value={evSubject}
                  onChange={(e) => setEvSubject(e.target.value)}
                  className="focus-ring w-full rounded-md bg-[#081014] border border-[#527484] px-2.5 py-2 text-xs text-[#F1F5F9]"
                />
              </label>
              <label className="block text-xs text-[#C4D5DE]">
                <span className="block mb-1">Predicate</span>
                <input
                  type="text"
                  value={evPredicate}
                  onChange={(e) => setEvPredicate(e.target.value)}
                  className="focus-ring w-full rounded-md bg-[#081014] border border-[#527484] px-2.5 py-2 text-xs font-mono-num text-[#F1F5F9]"
                />
              </label>
            </div>
            {evKind !== "RETRACT" && evKind !== "CHATTER" && (
              <label className="block text-xs text-[#C4D5DE]">
                <span className="block mb-1">Value</span>
                <input
                  type="text"
                  required
                  value={evValue}
                  onChange={(e) => setEvValue(e.target.value)}
                  className="focus-ring w-full rounded-md bg-[#081014] border border-[#527484] px-2.5 py-2 text-xs text-[#F1F5F9]"
                />
              </label>
            )}
            {evKind === "ALIAS_CORRECTION" && (
              <label className="block text-xs text-[#C4D5DE]">
                <span className="block mb-1">Alias Target Event</span>
                <select
                  value={evAliasTarget}
                  onChange={(e) => setEvAliasTarget(e.target.value)}
                  className="focus-ring w-full rounded-md bg-[#081014] border border-[#527484] px-2.5 py-2 text-xs text-[#F1F5F9]"
                >
                  <option value="">Select prior event (optional)</option>
                  {scenario.events
                    .filter((ev) => ev.kind !== "CHATTER" && ev.kind !== "RETRACT")
                    .map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        D{ev.day} {ev.subject}.{ev.predicate} = {ev.value ?? ""}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <label className="block text-xs text-[#C4D5DE]">
              <span className="block mb-1">Episode Text</span>
              <input
                type="text"
                value={evText}
                onChange={(e) => setEvText(e.target.value)}
                className="focus-ring w-full rounded-md bg-[#081014] border border-[#527484] px-2.5 py-2 text-xs text-[#F1F5F9]"
              />
            </label>
            <button
              type="submit"
              className="focus-ring inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-[#081014] hover:bg-[#2DD4BF] active:scale-[0.98] transition-all cursor-pointer min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add Event
            </button>
          </form>

          <form onSubmit={handleAddProbe} className="surface-panel rounded-2xl p-4 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#F1F5F9] m-0">
              Add Evaluation Probe ({scenario.probes.length})
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-[#C4D5DE]">
                <span className="block mb-1">Probe Kind</span>
                <select
                  value={prKind}
                  onChange={(e) => setPrKind(e.target.value as ProbeKind)}
                  className="focus-ring w-full rounded-md bg-[#081014] border border-[#527484] px-2.5 py-2 text-xs text-[#F1F5F9]"
                >
                  <option value="current">current</option>
                  <option value="historical">historical</option>
                  <option value="abstention">abstention</option>
                </select>
              </label>
              <label className="block text-xs text-[#C4D5DE]">
                <span className="block mb-1">Short Label</span>
                <input
                  type="text"
                  value={prLabel}
                  onChange={(e) => setPrLabel(e.target.value)}
                  className="focus-ring w-full rounded-md bg-[#081014] border border-[#527484] px-2.5 py-2 text-xs text-[#F1F5F9]"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-[#C4D5DE]">
                <span className="block mb-1">Subject</span>
                <input
                  type="text"
                  value={prSubject}
                  onChange={(e) => setPrSubject(e.target.value)}
                  className="focus-ring w-full rounded-md bg-[#081014] border border-[#527484] px-2.5 py-2 text-xs text-[#F1F5F9]"
                />
              </label>
              <label className="block text-xs text-[#C4D5DE]">
                <span className="block mb-1">Predicate</span>
                <input
                  type="text"
                  value={prPredicate}
                  onChange={(e) => setPrPredicate(e.target.value)}
                  className="focus-ring w-full rounded-md bg-[#081014] border border-[#527484] px-2.5 py-2 text-xs font-mono-num text-[#F1F5F9]"
                />
              </label>
            </div>
            {prKind === "historical" && (
              <label className="block text-xs text-[#C4D5DE]">
                <span className="block mb-1">Target As-Of Day</span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={prTargetDay}
                  onChange={(e) => setPrTargetDay(Number(e.target.value))}
                  className="focus-ring w-full rounded-md bg-[#081014] border border-[#527484] px-2.5 py-2 text-xs font-mono-num text-[#F1F5F9]"
                />
              </label>
            )}
            <button
              type="submit"
              className="focus-ring inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#243843] bg-[#16242C] px-4 py-2 text-xs font-semibold text-[#F1F5F9] hover:border-[#14B8A6]/60 active:scale-[0.98] transition-all cursor-pointer min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
              Add Probe
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
