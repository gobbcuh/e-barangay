// FR-25: "The system shall send email notifications about status changes."
//
// Previously scoped out because the obvious way to send email (a Supabase
// Edge Function + a provider like Resend, holding a secret API key) needs
// a real `supabase functions deploy` from the CLI — a step this sandbox
// genuinely cannot do, and risky to ship untested two days before the
// deadline. EmailJS (https://www.emailjs.com) sends email straight from
// the browser instead, no server/Edge Function/secret key involved — its
// "public key" is DESIGNED to be shipped in client code (same trust model
// as Supabase's anon key), so this fits the project's existing
// no-backend-server architecture instead of fighting it.
//
// Setup needed once, by whoever has the EmailJS account (free tier is
// enough for a class demo):
//   1. Create a free account at https://www.emailjs.com
//   2. Add an Email Service (e.g. connect a Gmail account) → copy its
//      Service ID.
//   3. Create one Email Template with these variables in the body:
//      {{to_email}}, {{to_name}}, {{subject}}, {{message}} → copy its
//      Template ID.
//   4. Account → General → copy the Public Key.
//   5. Put all three into .env (see .env.example):
//        VITE_EMAILJS_SERVICE_ID=...
//        VITE_EMAILJS_TEMPLATE_ID=...
//        VITE_EMAILJS_PUBLIC_KEY=...
//   6. Redeploy/restart the dev server so Vite picks up the new env vars.
//
// Until those three env vars are set, sendStatusEmail() below just logs a
// warning and does nothing — it never throws, so nothing else in the app
// breaks while this is being configured.

import emailjs from "@emailjs/browser";

const SERVICE_ID = import.meta.env.VITE_EMAILJS_SERVICE_ID;
const TEMPLATE_ID = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
const PUBLIC_KEY = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;

let warnedOnce = false;

// to: resident's email. name: resident's full name (for the greeting).
// subject/message: plain text — the template just drops these in.
export async function sendStatusEmail({ to, name, subject, message }) {
  if (!to) return { ok: false, error: "No recipient email on file." };
  if (!SERVICE_ID || !TEMPLATE_ID || !PUBLIC_KEY) {
    if (!warnedOnce) {
      console.warn(
        "FR-25 email notifications are not configured yet — set VITE_EMAILJS_SERVICE_ID/" +
          "TEMPLATE_ID/PUBLIC_KEY in .env (see src/lib/email-notifications.js). Skipping email, " +
          "the in-system notification (FR-20) still applies.",
      );
      warnedOnce = true;
    }
    return { ok: false, error: "Email notifications not configured." };
  }
  try {
    await emailjs.send(
      SERVICE_ID,
      TEMPLATE_ID,
      { to_email: to, to_name: name ?? "Resident", subject, message },
      { publicKey: PUBLIC_KEY },
    );
    return { ok: true };
  } catch (error) {
    // Never let an email failure block the status update it's attached
    // to — the in-system notification (FR-20) already covers this change,
    // email is a courtesy on top of it, not the only way to find out.
    console.error("Failed to send status-change email", error);
    return { ok: false, error: String(error?.text ?? error?.message ?? error) };
  }
}

export function documentStatusEmail({ referenceNumber, documentType, status }) {
  return {
    subject: `Update on your ${documentType} request (${referenceNumber})`,
    message: `Your request for ${documentType} (reference ${referenceNumber}) is now: ${status}.\n\nLog in to the resident portal to see details or download your certificate once it's ready.`,
  };
}

export function reportStatusEmail({ referenceNumber, type, status }) {
  return {
    subject: `Update on your problem report (${referenceNumber})`,
    message: `Your community problem report (${type}, reference ${referenceNumber}) is now: ${status}.\n\nLog in to the resident portal to see details.`,
  };
}

export function verificationStatusEmail({ status }) {
  return {
    subject:
      status === "Verified"
        ? "Your Barangay 902 account is verified"
        : "Your registration was reviewed",
    message:
      status === "Verified"
        ? "Your resident account has been verified. You can now sign in and request documents or file problem reports."
        : "Your registration was reviewed and not approved. Please check the resident portal or visit the Barangay 902 office for details.",
  };
}
