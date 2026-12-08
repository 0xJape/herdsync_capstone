"use client";

import { AlertTriangle, Bell, Check, ChevronDown, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Alert = { healthRecordId: number; livestockId: number; tagNumber: string; alertType: string; title: string; dueDate: string; status: "overdue" | "today" | "upcoming" | "later"; acknowledgedAt: string | null };
type AlertStatus = Alert["status"];
const labels: Record<AlertStatus, string> = { overdue: "Overdue", today: "Due today", upcoming: "Due soon", later: "Upcoming" };
const order: AlertStatus[] = ["overdue", "today", "upcoming", "later"];
const defaultExpanded: Record<AlertStatus, boolean> = { overdue: true, today: true, upcoming: false, later: false };

function dueText(alert: Alert) {
  const days = Math.round((new Date(`${alert.dueDate}T00:00:00`).getTime() - new Date(`${new Date().toLocaleDateString("en-CA")}T00:00:00`).getTime()) / 86_400_000);
  if (days < 0) return `${Math.abs(days)} day${days === -1 ? "" : "s"} overdue`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return new Date(`${alert.dueDate}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function NotificationDrawer({ open, onClose, onCountChange }: { open: boolean; onClose: () => void; onCountChange: (count: number) => void }) {
  const [alerts, setAlerts] = useState<Alert[]>([]), [loading, setLoading] = useState(false), [error, setError] = useState("");
  const [expanded, setExpanded] = useState<Record<AlertStatus, boolean>>(defaultExpanded);
  const closeButton = useRef<HTMLButtonElement>(null);
  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/alerts", { cache: "no-store" });
      if (!response.ok) throw new Error(response.status === 401 ? "Session expired. Sign in again." : "Notifications could not load.");
      const data: Alert[] = await response.json();
      const activeAlerts = data.filter((item) => !item.acknowledgedAt);
      const nextExpanded = { ...defaultExpanded };
      if (!order.some((status) => (status === "overdue" || status === "today") && activeAlerts.some((item) => item.status === status))) {
        const firstStatus = order.find((status) => activeAlerts.some((item) => item.status === status));
        if (firstStatus) nextExpanded[firstStatus] = true;
      }
      setExpanded(nextExpanded);
      setAlerts(data); onCountChange(activeAlerts.length);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Notifications could not load."); }
    finally { setLoading(false); }
  }
  useEffect(() => { if (open) { void Promise.resolve().then(load); requestAnimationFrame(() => closeButton.current?.focus()); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const keydown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [open, onClose]);
  if (!open) return null;
  const active = alerts.filter((item) => !item.acknowledgedAt);
  const toggleGroup = (status: AlertStatus) => setExpanded((current) => ({ ...current, [status]: !current[status] }));
  return <div className="notification-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section id="notification-drawer" className="notification-drawer" role="dialog" aria-modal="true" aria-labelledby="notification-title">
      <header className="notification-drawer-header"><h2 id="notification-title">Notifications</h2><button ref={closeButton} type="button" className="icon-button" aria-label="Close notifications" onClick={onClose}><X size={18}/></button></header>
      <div className="notification-drawer-summary"><Bell size={16}/><strong>{active.length}</strong><span>need attention</span></div>
      {error && <div className="operations-error" role="alert"><span>{error}</span><button onClick={() => void load()}>Retry</button></div>}
      {loading ? <p className="notification-empty" role="status">Loading notifications…</p> : active.length === 0 ? <div className="notification-empty"><Check size={28}/><strong>No notifications needing attention.</strong><span>Current care schedule is clear.</span></div> : <div className="notification-groups">{order.map((status) => {
        const items = active.filter((item) => item.status === status);
        if (!items.length) return null;
        return <section key={status} className={`notification-group notification-group-${status}`} aria-labelledby={`notifications-${status}`}>
          <h3 id={`notifications-${status}`}><button type="button" className="notification-group-toggle" aria-expanded={expanded[status]} aria-controls={`notification-group-items-${status}`} onClick={() => toggleGroup(status)}>{labels[status]}<span>{items.length}</span><ChevronDown className="notification-group-chevron" size={16} aria-hidden="true"/></button></h3>
          <div id={`notification-group-items-${status}`} className="notification-group-items" hidden={!expanded[status]}>{items.map((alert) => <Link key={`${alert.healthRecordId}:${alert.alertType}`} href={alert.alertType === "cesarean_review" ? `/pregnancy/${alert.healthRecordId}` : `/livestock/${alert.livestockId}`} onClick={onClose} className={`notification-item notification-${status}`} aria-label={`View cattle ${alert.tagNumber}: ${alert.title}, ${dueText(alert)}`}><span className="notification-icon"><AlertTriangle size={16}/></span><div className="notification-copy"><strong>Cattle {alert.tagNumber}</strong><span className="notification-care-pill">{alert.title}</span><time dateTime={alert.dueDate}>{dueText(alert)}</time></div><ChevronRight className="notification-chevron" size={18}/></Link>)}</div>
        </section>;
      })}</div>}
    </section>
  </div>;
}
