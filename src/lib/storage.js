import { supabase } from "@/supabaseClient";

// Storage buckets referenced by the app. These must exist in Supabase as
// private buckets (see CLAUDE.md "File handling") — ask the team to create
// them if an upload fails with "Bucket not found".
export const BUCKETS = {
  signatures: "signatures",
  proofs: "proofs",
  photos: "photos",
  certificates: "certificates",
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

// Uploads a signature-pad data URL and returns the storage path to save in
// a `signature_path` column. Never put the data URL itself in the database.
export async function uploadSignature(bucket, ownerId, dataUrl) {
  const blob = dataUrlToBlob(dataUrl);
  const path = `${ownerId}/${Date.now()}-signature.png`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    contentType: blob.type,
    upsert: false,
  });
  if (error) throw error;
  return path;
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
