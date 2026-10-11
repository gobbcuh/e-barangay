import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import { supabase } from "@/supabaseClient";
import {
  BUCKETS,
  uploadSignature,
  uploadDataUrl,
  uploadFile,
  getSignedUrl,
  getPublicUrl,
} from "@/lib/storage";

const AppContext = createContext(null);

// Display labels for profiles.verification_status, read by the UI as `user.status`.
export const ACCOUNT_STATUS = {
  verified: "Verified",
  pending: "Pending Verification",
  rejected: "Rejected",
};

const INVALID_LOGIN = "Incorrect email address or password. Please try again.";
// Same purpose as admin-store.jsx's GENERIC_SAVE_ERROR: a safe fallback that
// never shows a raw Postgres/Supabase Auth error string to a resident.
const GENERIC_ERROR =
  "Something went wrong. Please try again — if it keeps happening, let the barangay office know.";

// Load the profiles row that belongs to a Supabase Auth user.
async function fetchProfile(authUserId) {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("owner_id", authUserId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Keep the profiles columns and add the camelCase fields the existing pages read.
function toUser(profile) {
  return {
    ...profile,
    fullName: profile.full_name,
    birthday: profile.date_of_birth,
    contact: profile.contact_number ?? "",
    status: ACCOUNT_STATUS[profile.verification_status] ?? ACCOUNT_STATUS.pending,
  };
}

const INITIAL_REPORTS = [];

const INITIAL_REQUESTS = [];

// announcements has no `status` column — every row is published immediately
// (see CLAUDE.md schema). `description` here is the real `body` column,
// kept as `description` so the /announcements page needs no changes.
function toAnnouncement(row) {
  return {
    id: row.id,
    title: row.title,
    category: row.category ?? "General",
    description: row.body,
    date: row.published_at?.slice(0, 10),
    // Public bucket — plain URL string, no signing/network call needed
    // (see storage.js's getPublicUrl), so this stays a sync mapper.
    attachmentUrl: getPublicUrl(BUCKETS.announcementAttachments, row.attachment_path),
    attachmentName: row.attachment_name,
  };
}

const SUBMISSIONS_KEY = "eb902-submissions";
const pad = (n) => String(n).padStart(4, "0");
const today = () => new Date().toISOString().slice(0, 10);

// document_requests has no resident-info columns of its own (name, birthday,
// address, contact live on profiles) — those stay client-side for the
// receipt/signature only and are never written to this table.
// FR-13: certificateUrl is a short-lived signed link to the generated
// certificate PDF (see certificate-pdf.js / admin-store.jsx's
// updateDocument), present once staff mark the request "Ready for
// pickup". certificates is a 1:1 relation but PostgREST can hand it back
// as a single-item array depending on the join shape, so accept either.
async function toRequest(row) {
  const certificate = Array.isArray(row.certificates) ? row.certificates[0] : row.certificates;
  const certificateUrl = certificate?.pdf_path
    ? await getSignedUrl(BUCKETS.certificates, certificate.pdf_path)
    : null;
  return {
    id: row.reference_number,
    rawId: row.id,
    type: row.document_types?.name ?? "",
    fee: row.document_types?.fee ?? null,
    purpose: row.purpose,
    isForMinor: row.is_for_minor,
    minorName: row.minor_name,
    status: row.status,
    decisionReason: row.decision_reason,
    releasedTo: row.released_to,
    certificateUrl,
    date: row.submitted_at?.slice(0, 10),
  };
}

// problem_reports has no `title` column — the form's title is folded into
// `description` on write (see addReport) and split back out here for display.
function splitTitle(description) {
  const [first, ...rest] = String(description ?? "").split("\n\n");
  return rest.length ? { title: first, body: rest.join("\n\n") } : { title: "", body: first };
}

// photo_path/signature_path point at private Storage objects, so `photo`
// here is a short-lived signed URL (good for an hour), not the raw path.
function toReport(row, photoUrl) {
  const { title, body } = splitTitle(row.description);
  return {
    id: `RPT-${row.id.slice(0, 8).toUpperCase()}`,
    rawId: row.id,
    type: row.type,
    title,
    description: body,
    observedOn: row.observed_on,
    landmark: row.landmark,
    location: row.location,
    photo: photoUrl,
    status: row.status,
    priority: row.priority,
    remarks: row.remarks,
    referredTo: row.referred_to,
    reopenReason: row.reopen_reason,
    reopenedAt: row.reopened_at,
    date: row.submitted_at?.slice(0, 10),
  };
}
const normalize = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

export function AppProvider({ children }) {
  const [users, setUsers] = useState([]);
  const [user, setUser] = useState(null);
  const [allReports, setAllReports] = useState(INITIAL_REPORTS);
  const [allRequests, setAllRequests] = useState(INITIAL_REQUESTS);
  const [seq, setSeq] = useState(40);
  const [restored, setRestored] = useState(false);
  const [documentTypes, setDocumentTypes] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [myReports, setMyReports] = useState([]);
  const [announcements, setAnnouncements] = useState([]);

  // Announcements are public — fetched once on load, same table the admin
  // Announcements page writes to (see admin-store.jsx addAnnouncement).
  useEffect(() => {
    let active = true;
    supabase
      .from("announcements")
      .select("*")
      .order("published_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error("Failed to load announcements", error);
          return;
        }
        setAnnouncements((data ?? []).map(toAnnouncement));
      });
    return () => {
      active = false;
    };
  }, []);

  // Share resident submissions between browser tabs so the admin is notified right away.
  useEffect(() => {
    const load = () => {
      try {
        const saved = JSON.parse(localStorage.getItem(SUBMISSIONS_KEY) || "null");
        if (!saved) return;
        const merge = (prev, incoming) => {
          const fresh = (incoming || []).filter((n) => !prev.some((p) => p.id === n.id));
          return fresh.length ? [...fresh, ...prev] : prev;
        };
        setAllReports((prev) => merge(prev, saved.reports));
        setAllRequests((prev) => merge(prev, saved.requests));
        if (saved.seq) setSeq((s) => Math.max(s, saved.seq));
        if (saved.users?.length) {
          setUsers((prev) => {
            let changed = false;
            const next = prev.map((u) => {
              const match = saved.users.find((n) => normalize(n.email) === normalize(u.email));
              if (match && match.status !== u.status) {
                changed = true;
                return { ...u, status: match.status };
              }
              return u;
            });
            const fresh = saved.users.filter(
              (n) => !next.some((u) => normalize(u.email) === normalize(n.email)),
            );
            if (fresh.length) changed = true;
            return changed ? [...next, ...fresh] : prev;
          });
        }
      } catch {
        /* ignore unreadable storage */
      }
    };
    load();
    const onStorage = (e) => {
      if (e.key === SUBMISSIONS_KEY) load();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", load);
    // Fallback check so new reports show up within a second even if a tab event is missed.
    const timer = window.setInterval(load, 1000);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", load);
      window.clearInterval(timer);
    };
  }, []);
  // Share registrations and their verification status between tabs.
  const saveUser = useCallback((account) => {
    try {
      const saved = JSON.parse(localStorage.getItem(SUBMISSIONS_KEY) || "null") || {
        reports: [],
        requests: [],
        seq: 0,
      };
      const others = (saved.users || []).filter(
        (u) => normalize(u.email) !== normalize(account.email),
      );
      saved.users = [...others, account];
      localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(saved));
    } catch {
      /* storage unavailable */
    }
  }, []);
  const saveSubmission = useCallback((kind, item, nextSeq) => {
    try {
      const saved = JSON.parse(localStorage.getItem(SUBMISSIONS_KEY) || "null") || {
        reports: [],
        requests: [],
        seq: 0,
      };
      saved[kind] = [item, ...(saved[kind] || []).filter((i) => i.id !== item.id)];
      saved.seq = Math.max(saved.seq || 0, nextSeq);
      try {
        localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(saved));
      } catch {
        // Too large (e.g. photo) — save without images.
        const strip = (list) => (list || []).map((i) => ({ ...i, photo: null, signature: null }));
        saved.reports = strip(saved.reports);
        saved.requests = strip(saved.requests);
        if (saved[kind][0])
          saved[kind][0] = {
            ...saved[kind][0],
            photo: item.photo ?? null,
            signature: item.signature ?? null,
          };
        try {
          localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(saved));
          return;
        } catch {
          saved[kind][0] = { ...item, photo: null, signature: null };
        }
        localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(saved));
      }
    } catch {
      /* storage unavailable */
    }
  }, []);

  // Document types drive the request form (name, required proofs, fee,
  // validity) — fetched once, not resident-specific.
  useEffect(() => {
    let active = true;
    supabase
      .from("document_types")
      .select("*")
      .order("name")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error("Failed to load document types", error);
          return;
        }
        setDocumentTypes(data ?? []);
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchMyRequests = useCallback(async (residentId) => {
    if (!residentId) {
      setMyRequests([]);
      return;
    }
    const { data, error } = await supabase
      .from("document_requests")
      .select("*, document_types(name, fee), certificates(pdf_path)")
      .eq("resident_id", residentId)
      .order("submitted_at", { ascending: false });
    if (error) {
      console.error("Failed to load document requests", error);
      return;
    }
    setMyRequests(await Promise.all((data ?? []).map(toRequest)));
  }, []);

  useEffect(() => {
    fetchMyRequests(user?.id);
  }, [user?.id, fetchMyRequests]);

  const fetchMyReports = useCallback(async (residentId) => {
    if (!residentId) {
      setMyReports([]);
      return;
    }
    const { data, error } = await supabase
      .from("problem_reports")
      .select("*")
      .eq("resident_id", residentId)
      .order("submitted_at", { ascending: false });
    if (error) {
      console.error("Failed to load problem reports", error);
      return;
    }
    const withPhotos = await Promise.all(
      (data ?? []).map(async (row) => {
        const photoUrl = row.photo_path ? await getSignedUrl(BUCKETS.photos, row.photo_path) : null;
        return toReport(row, photoUrl);
      }),
    );
    setMyReports(withPhotos);
  }, []);

  useEffect(() => {
    fetchMyReports(user?.id);
  }, [user?.id, fetchMyReports]);

  // Each sync bumps this; a profile fetch that finishes after a newer auth event is dropped.
  const syncSeq = useRef(0);
  const syncSession = useCallback(async (session) => {
    const seq = ++syncSeq.current;
    if (!session) {
      setUser(null);
      return;
    }
    try {
      const profile = await fetchProfile(session.user.id);
      // FR-06: a deactivated account loses its session the next time it's
      // checked (tab reload, another tab signing in/out), same as login().
      if (profile && profile.is_active === false) {
        await supabase.auth.signOut();
        if (seq === syncSeq.current) setUser(null);
        return;
      }
      if (seq === syncSeq.current) setUser(profile ? toUser(profile) : null);
    } catch {
      if (seq === syncSeq.current) setUser(null);
    }
  }, []);

  // Restore the Supabase session on load and follow sign-in/sign-out from any tab.
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      await syncSession(data.session);
      if (active) setRestored(true);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      // INITIAL_SESSION is handled by getSession above; token refreshes don't change the profile.
      if (event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") return;
      // Supabase advises against awaiting its own calls inside this callback, so defer the fetch.
      setTimeout(() => syncSession(session), 0);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [syncSession]);

  const login = useCallback(async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(email).trim(),
      password,
    });
    if (error) {
      if (error.code === "email_not_confirmed") {
        return {
          ok: false,
          error: "Please confirm your email address using the link we sent before signing in.",
        };
      }
      return {
        ok: false,
        error: error.code === "invalid_credentials" ? INVALID_LOGIN : GENERIC_ERROR,
      };
    }

    let profile = null;
    try {
      profile = await fetchProfile(data.user.id);
    } catch {
      /* handled below */
    }
    if (!profile) {
      await supabase.auth.signOut();
      return {
        ok: false,
        error: "Your account profile could not be loaded. Please contact the Barangay 902 office.",
      };
    }
    // FR-06: a deactivated account (any role) is blocked at login, not deleted.
    if (profile.is_active === false) {
      await supabase.auth.signOut();
      return {
        ok: false,
        error: "This account has been deactivated. Please contact the Barangay 902 office.",
      };
    }
    // Only residents go through verification; staff and admin accounts are created by the office.
    if (profile.role === "resident" && profile.verification_status !== "verified") {
      await supabase.auth.signOut();
      const status = ACCOUNT_STATUS[profile.verification_status];
      return {
        ok: false,
        status,
        error:
          profile.verification_status === "rejected"
            ? "Your resident registration was rejected. Please visit the Barangay 902 office to update your submitted requirements."
            : "Your resident account is still pending verification. The barangay office will review your registration before you can sign in.",
      };
    }
    setUser(toUser(profile));
    return { ok: true, role: profile.role };
  }, []);

  // handle_new_user() builds the profiles row from these raw_user_meta_data keys.
  const register = useCallback(async (data) => {
    const { data: result, error } = await supabase.auth.signUp({
      email: String(data.email).trim(),
      password: data.password,
      options: {
        data: {
          full_name: data.fullName,
          date_of_birth: data.birthday,
          address: data.address,
          // FR-01: the date the resident says they started residing here,
          // as typed at registration — self-reported, not staff-verified.
          // Staff verification (admin-store.jsx's updateResident) only
          // backfills this if it's somehow still empty; it no longer
          // overwrites a real self-reported date.
          resident_since: data.residentSince || null,
          contact_number: data.contact,
        },
      },
    });
    if (error) {
      return {
        ok: false,
        error:
          error.code === "user_already_exists"
            ? "This email is already registered."
            : GENERIC_ERROR,
      };
    }
    // With email confirmation on, Supabase hides duplicates by returning a user with no identities.
    if (result.user && result.user.identities?.length === 0) {
      return { ok: false, error: "This email is already registered." };
    }

    // FR-02: upload the proof-of-residency/valid-ID file and save the typed
    // ID type/number. This can only happen while `result.session` exists —
    // if email confirmation is turned on in Supabase Auth, signUp() returns
    // no session and there is no authenticated client to upload with until
    // the resident confirms their email and signs in for the first time.
    // This project's registration flow (step 4's "Pending Verification"
    // copy, and the pre-existing signOut-if-present line below) assumes
    // confirmation is off, so this is the normal path; if that assumption
    // changes, this upload needs to move to a one-time "finish your
    // registration" step after first sign-in instead.
    // If the proof upload or the privacy-consent/ID-info write fails, the
    // account still needs to exist (so the resident isn't blocked and staff
    // can follow up) — but silently saying "Account created" when a
    // *required* file never actually saved would leave the resident with
    // no idea their registration is incomplete. This warning string is
    // returned to register.jsx, which shows it alongside the normal
    // "pending verification" success message instead of hiding it.
    let proofWarning = null;
    if (result.session) {
      try {
        // FR-01: "shall record the person's acceptance of a data privacy
        // notice" — register.jsx requires the checkbox before submit; this
        // is what actually records *when* they accepted it.
        const patch = {
          privacy_consent_at: data.privacyConsent ? new Date().toISOString() : null,
        };
        if (data.proofFile) {
          patch.id_type = data.idType;
          patch.id_number = data.idNumber;
          patch.proof_of_residency_path = await uploadFile(
            BUCKETS.residencyProofs,
            result.user.id,
            data.proofFile,
          );
        }
        const { error: proofError } = await supabase
          .from("profiles")
          .update(patch)
          .eq("owner_id", result.user.id);
        if (proofError) {
          console.error("Failed to save proof of residency", proofError);
          proofWarning =
            "Your account was created, but we couldn't save your proof of residency. Please bring it (or re-upload it) when you visit the Barangay 902 office, or try registering again.";
        }
      } catch (uploadError) {
        // Don't fail the whole registration over a storage hiccup — the
        // account still needs to exist so staff can follow up.
        console.error("Failed to upload proof of residency", uploadError);
        proofWarning =
          "Your account was created, but we couldn't save your proof of residency. Please bring it (or re-upload it) when you visit the Barangay 902 office, or try registering again.";
      }
    }

    // New residents stay signed out until the barangay office verifies them.
    if (result.session) await supabase.auth.signOut();
    return { ok: true, user: result.user, warning: proofWarning };
  }, []);

  // FR-24: real password recovery. Supabase emails a link that lands on
  // /reset-password with a recovery session already attached; that route
  // calls supabase.auth.updateUser({ password }) to finish the flow. No
  // Edge Function/service-role key needed — this is the built-in
  // passwordless-recovery email Supabase Auth sends on its own.
  const requestPasswordReset = useCallback(async (email) => {
    const trimmed = String(email ?? "").trim();
    if (!trimmed) return { ok: false, error: "Please enter your email address." };
    const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) return { ok: false, error: GENERIC_ERROR };
    // Supabase intentionally doesn't reveal whether the email exists, to
    // avoid leaking which addresses are registered residents.
    return {
      ok: true,
      message:
        "If that email matches a registered account, a password reset link has been sent to it.",
    };
  }, []);

  const setUserStatus = useCallback(
    (email, status) => {
      setUsers((prev) =>
        prev.map((u) => {
          if (normalize(u.email) !== normalize(email)) return u;
          const updated = { ...u, status };
          saveUser(updated);
          return updated;
        }),
      );
      setUser((current) =>
        current && normalize(current.email) === normalize(email) ? { ...current, status } : current,
      );
    },
    [saveUser],
  );

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
  }, []);

  const updateProfile = useCallback((data) => {
    setUser((prev) => ({ ...prev, ...data }));
    setUsers((prev) => prev.map((u) => (u.id === data.id ? { ...u, ...data } : u)));
  }, []);

  // data: { type, title, description, observedOn, priority, location,
  // landmark, photo, signature }. photo/signature are data URLs from the
  // form; problem_reports has no `title` column, so it's folded into
  // description on the way in and split back out by toReport on the way out.
  const addReport = useCallback(
    async (data) => {
      if (!user) throw new Error("You must be signed in to submit a report.");
      const signaturePath = await uploadSignature(BUCKETS.signatures, user.id, data.signature);
      const photoPath = data.photo
        ? await uploadDataUrl(BUCKETS.photos, user.id, data.photo, "photo")
        : null;

      const { data: row, error } = await supabase
        .from("problem_reports")
        .insert({
          resident_id: user.id,
          type: data.type,
          description: data.title ? `${data.title}\n\n${data.description}` : data.description,
          observed_on: data.observedOn,
          landmark: data.landmark,
          location: data.location,
          priority: data.priority,
          photo_path: photoPath,
          signature_path: signaturePath,
        })
        .select("*")
        .single();
      if (error) throw error;

      setSeq((s) => s + 1);
      const photoUrl = photoPath ? await getSignedUrl(BUCKETS.photos, photoPath) : null;
      const report = toReport(row, photoUrl);
      setMyReports((prev) => [report, ...prev]);
      return report;
    },
    [seq, user],
  );

  // data: { documentTypeId, purpose, signature, isForMinor, minorName, proofFiles }
  // signature is the SignaturePad data URL; proofFiles is a FileList/array,
  // each matched to document_types.required_proofs — both get uploaded to
  // Storage, never written inline as base64 (see CLAUDE.md "File handling").
  const addRequest = useCallback(
    async (data) => {
      if (!user) throw new Error("You must be signed in to submit a request.");
      const referenceNumber = `DOC-2026-${pad(seq + 200)}`;
      const signaturePath = await uploadSignature(BUCKETS.signatures, user.id, data.signature);

      let insertResult = await supabase
        .from("document_requests")
        .insert({
          reference_number: referenceNumber,
          resident_id: user.id,
          document_type_id: data.documentTypeId,
          purpose: data.purpose,
          is_for_minor: Boolean(data.isForMinor),
          minor_name: data.isForMinor ? data.minorName : null,
          signature_path: signaturePath,
        })
        .select("*, document_types(name, fee)")
        .single();

      // Unique reference_number collision is rare but possible — retry once.
      if (insertResult.error?.code === "23505") {
        insertResult = await supabase
          .from("document_requests")
          .insert({
            reference_number: `DOC-2026-${pad(seq + 200)}-${Date.now().toString(36).slice(-4)}`,
            resident_id: user.id,
            document_type_id: data.documentTypeId,
            purpose: data.purpose,
            is_for_minor: Boolean(data.isForMinor),
            minor_name: data.isForMinor ? data.minorName : null,
            signature_path: signaturePath,
          })
          .select("*, document_types(name, fee)")
          .single();
      }
      if (insertResult.error) throw insertResult.error;
      const row = insertResult.data;

      // If a proof or the guardian-linking document fails to attach, the
      // request itself has already been submitted (it has its own
      // reference number) — but silently returning as if everything
      // attached would leave the resident, and staff reviewing BR-03/BR-08,
      // unaware a required file is actually missing. Collected into a
      // `warning` on the returned request instead of only logging it.
      let proofWarning = null;
      const proofFiles = Array.from(data.proofFiles ?? []);
      if (proofFiles.length) {
        const proofRows = [];
        for (const file of proofFiles) {
          const filePath = await uploadFile(BUCKETS.proofs, user.id, file);
          proofRows.push({
            document_request_id: row.id,
            file_path: filePath,
            proof_type: file.name,
          });
        }
        const { error: proofsError } = await supabase.from("proofs").insert(proofRows);
        if (proofsError) {
          console.error("Failed to save proof records", proofsError);
          proofWarning = `Your request ${referenceNumber} was submitted, but we couldn't save your supporting documents. Please bring them when you follow up, or contact the Barangay 902 office.`;
        }
      }

      // BR-08: for a minor request, the guardian-linking document (birth
      // certificate / guardianship document) is stored as its own `proofs`
      // row, tagged with a fixed proof_type so staff can recognize it in
      // the review UI regardless of the uploaded filename — no schema
      // change needed, same table/bucket as regular proofs.
      if (data.isForMinor && data.guardianDocument) {
        const guardianPath = await uploadFile(BUCKETS.proofs, user.id, data.guardianDocument);
        const { error: guardianError } = await supabase.from("proofs").insert({
          document_request_id: row.id,
          file_path: guardianPath,
          proof_type: "Guardian Linking Document",
        });
        if (guardianError) {
          console.error("Failed to save guardian document", guardianError);
          proofWarning = `Your request ${referenceNumber} was submitted, but we couldn't save the guardian linking document. Please bring it when you follow up, or contact the Barangay 902 office.`;
        }
      }

      setSeq((s) => s + 1);
      const req = await toRequest(row);
      req.warning = proofWarning;
      setMyRequests((prev) => [req, ...prev]);
      return req;
    },
    [seq, user],
  );

  // FR-19: resident cancels their own still-pending request. RLS (see
  // supabase/migrations/20261010_add_fr19_cancel_request.sql) only allows
  // this while status is 'Submitted'/'Under review', so a request staff
  // has already acted on is rejected by the database, not just hidden by
  // the UI.
  const cancelRequest = useCallback(async (requestId) => {
    const { data, error } = await supabase
      .from("document_requests")
      .update({ status: "Cancelled" })
      .eq("id", requestId)
      .select("*, document_types(name, fee)")
      .single();
    if (error) {
      return { ok: false, error: "This request can no longer be cancelled." };
    }
    const updated = await toRequest(data);
    setMyRequests((prev) => prev.map((r) => (r.id === requestId ? updated : r)));
    return { ok: true };
  }, []);

  // Realism fix: staff marking a report "Resolved" is their own
  // attestation that the issue was fixed in the real world — the system
  // has no way to sense that directly, same as every real civic-tech
  // system (NYC 311, SeeClickFix). This is the standard mitigation: the
  // resident who filed it can say "no, it isn't" and reopen it. RLS (see
  // supabase/migrations/20261011_add_reopen_and_claimant.sql) only allows
  // this while status is 'Resolved' and only into 'In Progress', so a
  // report staff has already fully 'Closed' (e.g. after being referred
  // elsewhere) can't be touched this way.
  const reopenReport = useCallback(async (reportId, reason) => {
    const { data, error } = await supabase
      .from("problem_reports")
      .update({
        status: "In Progress",
        reopen_reason: reason,
        reopened_at: new Date().toISOString(),
      })
      .eq("id", reportId)
      .select("*")
      .single();
    if (error) {
      return { ok: false, error: "This report can no longer be reopened." };
    }
    const photoUrl = data.photo_path ? await getSignedUrl(BUCKETS.photos, data.photo_path) : null;
    const updated = toReport(data, photoUrl);
    setMyReports((prev) => prev.map((r) => (r.id === reportId ? updated : r)));
    return { ok: true };
  }, []);

  const requests = myRequests;
  const reports = myReports;

  const value = useMemo(
    () => ({
      users,
      user,
      restored,
      reports,
      requests,
      allReports,
      allRequests,
      documentTypes,
      announcements,
      login,
      register,
      requestPasswordReset,
      setUserStatus,
      logout,
      updateProfile,
      addReport,
      addRequest,
      cancelRequest,
      reopenReport,
    }),
    [
      users,
      user,
      restored,
      reports,
      requests,
      allReports,
      allRequests,
      documentTypes,
      announcements,
      login,
      register,
      requestPasswordReset,
      setUserStatus,
      logout,
      cancelRequest,
      reopenReport,
      updateProfile,
      addReport,
      addRequest,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
