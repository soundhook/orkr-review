/* ORKr waitlist notification (all users). One short email to Johnny for each NEW signup, so he can collect them in his inbox.
   - Sent through the Cloudflare Email Service / Email Workers `send_email` binding named WAITLIST_MAIL. With no binding this
     module does nothing, so signup, local tests and a deploy without the binding all keep working.
   - Goes to one address only (the owner). It never emails the person who signed up. Reply-To is the signer, so Johnny can
     answer straight from his inbox to invite them.
   - A notification, not a record: the Durable Object copy stays the source of truth. notifyJoin never throws, and the caller
     does not wait on it for the signup answer.
   - Reads no secret. The signer's address was already validated by cleanEmail (no spaces, no line breaks), and the name by cleanName. */

export const MAIL = {
  to: "owner@example.com",         // TEMPLATE: the real owner address is set on the worker with env.WAITLIST_NOTIFY_TO.
  from: "waitlist@orkr.app",      // must be an orkr.app address (Email Service sender domain). Override with env.WAITLIST_NOTIFY_FROM.
  fromName: "ORKr waitlist",
  subject: "Waitlist",
  perHour: 60                     // at most this many notifications an hour; signups past it are still stored, just not mailed
};

export function ptTime(iso) {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(d);
}
const where = (src) => (src === "landing" ? "landing" : "/waitlist");

export function buildNotice(row, env) {
  const to = String((env && env.WAITLIST_NOTIFY_TO) || MAIL.to), from = String((env && env.WAITLIST_NOTIFY_FROM) || MAIL.from);
  const text = ["Email: " + row.email, "Name: " + (row.name || "(not given)"), "Time (PT): " + ptTime(row.at), "Source: " + where(row.src), ""].join("\n");
  return { to, from, subject: MAIL.subject, text, replyTo: row.email };
}

// Legacy raw-message path, used only if the structured send says the sender domain is not onboarded for Email Sending yet
// but Email Routing is on (a plain send_email binding to a verified destination).
function rawMessage(m) {
  const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/(.{76})/g, "$1\r\n");
  const id = "<" + crypto.randomUUID() + "@orkr.app>";
  return ["From: " + MAIL.fromName + " <" + m.from + ">", "To: " + m.to, "Reply-To: " + m.replyTo, "Subject: " + m.subject, "Message-ID: " + id, "Date: " + new Date().toUTCString(),
    "MIME-Version: 1.0", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", b64(m.text), ""].join("\r\n");
}
const DOMAIN_CODES = new Set(["E_SENDER_DOMAIN_NOT_AVAILABLE", "E_SENDER_DOMAIN_NOT_CONFIGURED", "E_EMAIL_SENDING_NOT_READY"]);

// Returns { sent: bool, code?: string }. Never throws.
export async function notifyJoin(env, row) {
  const bin = env && env.WAITLIST_MAIL;
  if (!bin || typeof bin.send !== "function") return { sent: false, code: "no_binding" };
  const m = buildNotice(row, env);
  try {
    await bin.send({ to: m.to, from: { email: m.from, name: MAIL.fromName }, subject: m.subject, text: m.text, replyTo: m.replyTo });
    return { sent: true };
  } catch (e) {
    const code = String((e && e.code) || (e instanceof TypeError ? "type_error" : "send_failed")).slice(0, 40);
    if (DOMAIN_CODES.has(code)) {
      try {
        const { EmailMessage } = await import("cloudflare:email");
        await bin.send(new EmailMessage(m.from, m.to, rawMessage(m)));
        return { sent: true, via: "legacy" };
      } catch (e2) { return { sent: false, code: String((e2 && e2.code) || "legacy_failed").slice(0, 40) }; }
    }
    return { sent: false, code };
  }
}
