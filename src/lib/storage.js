import { supabase } from "@/supabaseClient";

// Storage buckets referenced by the app. These must exist in Supabase as
// private buckets (see CLAUDE.md "File handling") — ask the team to create
// them if an upload fails with "Bucket not found".
export const BUCKETS = {
  signatures: "signatures",
  proofs: "proofs",
  photos: "photos",
  certificates: "certificates",
  // FR-02: proof of residency/valid ID, uploaded at registration (see
  // supabase/migrations/20261010_add_fr02_residency_proof.sql).
  residencyProofs: "residency-proofs",
  // Announcement attachments — public, unlike every bucket above (see
  // supabase/migrations/20261011_add_announcements_attachment.sql): the
  // public /announcements page and homepage preview need to show these
  // to unauthenticated visitors too.
  announcementAttachments: "announcement-attachments",
};

// SignaturePad gives us canvas.toDataURL("image/png") — convert that back
// into a real file before it goes anywhere near Storage or a db column.
function dataUrlToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(",");
  const mime = header.match(/data:(.*);base64/)?.[1] ?? "image/png";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

// Uploads any canvas/FileReader data URL (signature pad, photo preview) and
// returns the storage path to save in a `signature_path`/`photo_path`
// column. Never put the data URL itself in the database.
export async function uploadDataUrl(bucket, ownerId, dataUrl, label = "file") {
  const blob = dataUrlToBlob(dataUrl);
  const ext = blob.type.split("/")[1] || "png";
  const path = `${ownerId}/${Date.now()}-${label}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    contentType: blob.type,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

// Back-compat name used by the signature-pad call sites.
export const uploadSignature = (bucket, ownerId, dataUrl) =>
  uploadDataUrl(bucket, ownerId, dataUrl, "signature");

// Private buckets need a signed URL to display anything (an <img src>
// can't read a private object directly). expiresIn is in seconds.
export async function getSignedUrl(bucket, path, expiresIn = 3600) {
  if (!path) return null;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error) {
    console.error(`Failed to sign ${bucket}/${path}`, error);
    return null;
  }
  return data.signedUrl;
}

// Public buckets (currently just announcement-attachments) can be read
// directly — no signing, no network round-trip, just a URL string.
export function getPublicUrl(bucket, path) {
  if (!path) return null;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

// No stored content-type column for announcement attachments — this is
// just enough to tell an image (render inline, Facebook-post style) from
// anything else (PDF, etc. — render as a document preview tile instead).
export function isImageAttachmentName(name) {
  return /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(name || "");
}

// Uploads an arbitrary File (proof document, report photo, etc.) and
// returns the storage path to save in a `file_path`/`photo_path` column.
export async function uploadFile(bucket, ownerId, file) {
  const safeName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_");
  const path = `${ownerId}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (error) throw error;
  return path;
}

// FR-13: uploads generated certificate PDF bytes (pdf-lib's .save() output,
// a Uint8Array — not a File/Blob) and returns the storage path to save in
// certificates.pdf_path. upsert: true because re-issuing a certificate for
// the same request (e.g. staff re-generates after a correction) should
// overwrite, not pile up duplicate files.
export async function uploadPdfBytes(bucket, ownerId, bytes, label = "certificate") {
  const path = `${ownerId}/${label}.pdf`;
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, bytes, { contentType: "application/pdf", upsert: true });
  if (error) throw error;
  return path;
}
