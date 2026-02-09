"use client";

import { useState } from "react";
import AlertCard from "../../components/AlertCard";
import FiltersBar from "../../components/FiltersBar";
import { useFilters, useShipments } from "../../stores";
import { buildAlerts } from "../../lib/alerts";
import {
  computeKPIs,
  filterShipments,
  formatNumber,
  formatPercent,
  kpiStatus,
  KPI_THRESHOLDS
} from "../../lib/kpi";

export default function AlertsPage() {
  const { shipments } = useShipments();
  const { filters } = useFilters();
  const filtered = filterShipments(shipments, filters);
  const alerts = buildAlerts(filtered, filters.endDate);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState("");
  const [mailMessages, setMailMessages] = useState<
    { role: "user" | "assistant"; content: string }[]
  >([
    {
      role: "assistant",
      content:
        "Ask me to draft a late-shipment email (e.g., 'Draft customer update')."
    }
  ]);
  const [mailInput, setMailInput] = useState("");

  const kpis = computeKPIs(filtered);
  const redKpis = [
    {
      label: "Freight Cost per Shipment",
      value: `$${formatNumber(kpis.costPerShipment)}`,
      status: kpiStatus("costPerShipment", kpis.costPerShipment)
    },
    {
      label: "Cost per Mile",
      value: `$${formatNumber(kpis.costPerMile)}`,
      status: kpiStatus("costPerMile", kpis.costPerMile)
    },
    {
      label: "On-Time Delivery Rate",
      value: formatPercent(kpis.onTimeRate),
      status: kpiStatus("onTimeRate", kpis.onTimeRate)
    },
    {
      label: "Transit Time Variance",
      value: `${formatNumber(kpis.transitTimeVariance)} days`,
      status: kpiStatus("transitVariance", kpis.transitTimeVariance)
    },
    {
      label: "Carrier On-Time Performance",
      value: formatPercent(kpis.carrierOnTimeRate),
      status: kpiStatus("carrierOnTimeRate", kpis.carrierOnTimeRate)
    },
    {
      label: "Tender Acceptance Rate",
      value: formatPercent(kpis.tenderAcceptanceRate),
      status: kpiStatus("tenderAcceptance", kpis.tenderAcceptanceRate)
    },
    {
      label: "Delay Rate",
      value: formatPercent(kpis.delayRate),
      status: kpiStatus("delayRate", kpis.delayRate)
    }
  ].filter((item) => item.status === "red");

  const delayedShipments = filtered.filter((record) => {
    const statusValue = (record.onTimeStatus ?? "").toLowerCase();
    if (statusValue.includes("delayed")) {
      return true;
    }
    if (record.delays && record.delays > 0) {
      return true;
    }
    return false;
  });

  const buildDraftEmail = () => {
    if (delayedShipments.length === 0) {
      return "No delayed shipments found in the current filter window.";
    }
    const target = delayedShipments[0];
    const route = `${target.originCity} -> ${target.destinationCity}`;
    const eta = target.estimatedDeliveryDate || "the scheduled date";
    const delayDays = target.delays ? `${target.delays} day(s)` : "a delay";
    return [
      `Subject: Update on shipment ${target.shipmentId}`,
      "",
      `Hello,`,
      "",
      `We wanted to provide an update on shipment ${target.shipmentId} (${route}).`,
      `The latest ETA is ${eta}, and it is currently tracking ${delayDays}.`,
      `Carrier: ${target.carrierName}.`,
      "",
      "We are monitoring the shipment and will share the next update within 24 hours.",
      "Please let us know if you have any questions.",
      "",
      "Best regards,",
      "Logistics Team"
    ].join("\n");
  };

  const handleDraft = () => {
    const prompt = mailInput.trim() || "Draft customer update";
    const reply = buildDraftEmail();
    setMailMessages((messages) => [
      ...messages,
      { role: "user", content: prompt },
      { role: "assistant", content: reply }
    ]);
    setMailInput("");
  };

  const handleSendAlerts = async () => {
    if (redKpis.length === 0) {
      setStatus("No red KPIs to send.");
      return;
    }
    setSending(true);
    setStatus("Sending alert email...");
    try {
      const response = await fetch("/api/alerts/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          redKpis: redKpis.map(({ label, value }) => ({ label, value })),
          context: {
            filters,
            thresholds: {
              onTimeRate: KPI_THRESHOLDS.onTimeRate,
              delayRate: KPI_THRESHOLDS.delayRate,
              costPerShipment: KPI_THRESHOLDS.costPerShipment,
              costPerMile: KPI_THRESHOLDS.costPerMile,
              transitVariance: KPI_THRESHOLDS.transitVariance,
              tenderAcceptance: KPI_THRESHOLDS.tenderAcceptance
            }
          }
        })
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Failed to send alerts.");
      }
      setStatus("Alert email sent.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Send failed.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <h1 className="page-title">Alerts & Exceptions</h1>
          <p className="page-subtitle">
            Automated exceptions triggered by threshold breaches and trend drops.
          </p>
        </div>
        <div className="page-actions">
          <button className="ghost">Export Log</button>
          <button onClick={handleSendAlerts} disabled={sending}>
            {sending ? "Sending..." : "Send Alert"}
          </button>
        </div>
      </div>

      <FiltersBar shipments={shipments} />

      <div className="alert-list">
        {alerts.length === 0 ? (
          <div className="card">No alerts triggered in this period.</div>
        ) : (
          alerts.map((alert, index) => (
            <AlertCard key={`${alert.kpi}-${index}`} {...alert} />
          ))
        )}
      </div>

      <div className="card" style={{ marginTop: 20 }}>
        <div className="kpi-label">Customer Mail Assistant (Demo)</div>
        <div className="chat-body" style={{ marginTop: 12, maxHeight: 240 }}>
          {mailMessages.map((message, index) => (
            <div
              key={`${message.role}-${index}`}
              className={`chat-bubble ${message.role}`}
            >
              {message.content}
            </div>
          ))}
        </div>
        <div className="chat-input" style={{ marginTop: 10 }}>
          <input
            value={mailInput}
            placeholder="Draft customer update for delayed shipment..."
            onChange={(event) => setMailInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                handleDraft();
              }
            }}
          />
          <button onClick={handleDraft}>Draft</button>
        </div>
      </div>

      {status ? (
        <div className="card" style={{ marginTop: 16 }}>
          {status}
        </div>
      ) : null}
    </div>
  );
}
