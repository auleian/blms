// Provider-agnostic SMS gateway abstraction. The system has one outbound
// concern (deliver an OTP to a kin's phone) and one inbound concern (receive
// AGREE/OBJECT replies via webhook). Drivers handle the wire format; this
// module defines the contract.
//
// Drivers:
//   ConsoleGateway — logs to stdout. Default for dev. Lets you read the OTP
//                    from server logs and type it into the dev simulator.
//   HttpGateway    — POSTs to a configured webhook. Compatible with
//                    capcom6/android-sms-gateway local mode and any other
//                    gateway that takes JSON `{to, message}`.
//
// Selection is by env var SMS_GATEWAY_DRIVER ∈ { console, http }.

import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";

class ConsoleGateway {
  /** @param {{ to: string, message: string }} args */
  async send({ to, message }) {
    const id = `console-${randomUUID()}`;
    // eslint-disable-next-line no-console
    console.log(`[SMS → ${to}] ${message}\n  id=${id}`);
    return { id, status: "delivered" };
  }
}

class HttpGateway {
  constructor({ url, authHeader }) {
    if (!url) throw new Error("SMS_GATEWAY_HTTP_URL is required for the http driver");
    this.url = url;
    this.authHeader = authHeader;
  }

  async send({ to, message }) {
    const headers = { "Content-Type": "application/json" };
    if (this.authHeader) headers.Authorization = this.authHeader;
    const res = await fetch(this.url, {
      method: "POST",
      headers,
      body: JSON.stringify({ to, message }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`SMS gateway HTTP ${res.status}: ${body.slice(0, 200)}`);
    }
    let body = {};
    try { body = await res.json(); } catch { /* gateway may not return JSON */ }
    return { id: body.id ?? body.messageId ?? `http-${Date.now()}`, status: body.status ?? "queued" };
  }
}

/**
 * Builds the kin-OTP outbound SMS body. Kept as a single helper so the
 * format is consistent across drivers and easy to unit-test.
 */
export function formatKinOtpMessage({ kinName, sellerName, parcelLabel, otp }) {
  // Aim well under 160 chars to avoid multipart costs.
  return (
    `BLMS: ${sellerName} is selling ${parcelLabel}. ` +
    `As ${kinName}'s kin, reply AGREE ${otp} to support, ` +
    `or OBJECT ${otp} to halt. Do not share this code.`
  );
}

/**
 * Normalise an MSISDN so two callers using different formats compare equal.
 *   "+256 770 111 222" → "256770111222"
 *   "0770111222"        → "256770111222"
 *   "256770111222"      → "256770111222"
 *
 * Strips every non-digit character, then converts a leading "0" (Uganda's
 * trunk prefix) into "256". Returns "" for null/empty input.
 */
export function normPhone(p) {
  if (!p) return "";
  return String(p).replace(/\D/g, "").replace(/^0/, "256");
}

/**
 * Parse an inbound SMS body into a normalised vote intent. Returns null if
 * the body is not a valid kin reply (we ignore unrecognised messages).
 *
 *   "AGREE 482915"  → { vote: "AGREED",   otp: "482915" }
 *   "OBJECT 482915" → { vote: "OBJECTED", otp: "482915" }
 *
 * Tolerates leading whitespace, mixed case, and trailing junk.
 */
export function parseKinReply(body) {
  if (typeof body !== "string") return null;
  const m = body.trim().match(/^(AGREE|OBJECT)\s+(\d{4,8})/i);
  if (!m) return null;
  const verb = m[1].toUpperCase();
  return {
    vote: verb === "AGREE" ? "AGREED" : "OBJECTED",
    otp: m[2],
  };
}

let _gateway;
export function getSmsGateway() {
  if (_gateway) return _gateway;
  const driver = env.sms?.driver ?? "console";
  if (driver === "http") {
    _gateway = new HttpGateway({
      url: env.sms.httpUrl,
      authHeader: env.sms.httpAuth,
    });
  } else {
    _gateway = new ConsoleGateway();
  }
  return _gateway;
}

// Test/dev hook — replace the cached gateway, e.g. with a recording fake.
export function setSmsGateway(g) { _gateway = g; }
