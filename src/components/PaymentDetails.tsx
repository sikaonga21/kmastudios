import { useState } from "react";
import { Check, Copy, Landmark, Smartphone } from "lucide-react";
import type { PaymentMethod } from "../../shared/types";
import { copyText } from "../lib/links";

function readableOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 160 ? "#111111" : "#FFFFFF";
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    if (await copyText(text)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  }
  return (
    <button type="button" className={`copy-btn${copied ? " copied" : ""}`} onClick={copy} aria-label={`${label} ${text}`}>
      {copied ? <Check size={16} /> : <Copy size={16} />}
      <span>{copied ? "Copied" : label}</span>
    </button>
  );
}

export function PaymentDetails({ methods }: { methods: PaymentMethod[] }) {
  if (!methods.length) return null;
  return (
    <div className="pay-grid">
      {methods.map((m) => (
        <article key={m.id} className="pay-card">
          <div className="pay-badge" style={{ background: m.color, color: readableOn(m.color) }} aria-hidden="true">
            {m.kind === "bank" ? <Landmark size={22} /> : <Smartphone size={22} />}
          </div>
          <div className="pay-body">
            <span className="pay-kind">
              {m.kind === "bank" ? "Bank transfer" : "Mobile money"}
              {m.note ? ` · ${m.note}` : ""}
            </span>
            <h3>{m.provider}</h3>
            <dl>
              <div>
                <dt>Account name</dt>
                <dd>{m.accountName}</dd>
              </div>
              <div>
                <dt>{m.kind === "bank" ? "Account number" : "Number"}</dt>
                <dd className="pay-number">{m.number}</dd>
              </div>
            </dl>
          </div>
          <CopyButton text={m.number} />
        </article>
      ))}
    </div>
  );
}
