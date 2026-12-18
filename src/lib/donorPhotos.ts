// Donor photos live in the "photos" bucket at donations/<donation id>.jpg.
// The folder listing tells us who has one, so no database column is needed;
// the existing storage rules already let only super/admin write there.
import { supabase } from "./supabase";

export const donorPhotoPath = (id: string) => `donations/${id}.jpg`;

/** Files this small are the blank left behind by removeDonorPhoto. */
const BLANK_MAX = 1500;

/** Donation id → version (changes whenever the photo is replaced). */
export type DonorPhotos = Record<string, string>;

export async function loadDonorPhotos(): Promise<DonorPhotos> {
  const out: DonorPhotos = {};
  const size = 1000;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await supabase().storage.from("photos").list("donations", { limit: size, offset });
    if (error) throw error;
    for (const f of data || []) {
      if (f.name.endsWith(".jpg") && Number(f.metadata?.size ?? 0) > BLANK_MAX) out[f.name.slice(0, -4)] = f.updated_at || "1";
    }
    if (!data || data.length < size) return out;
  }
}

const jpeg = (c: HTMLCanvasElement, q: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("photo"))), "image/jpeg", q));

/** Square-crop and shrink. Tall photos are cropped nearer the top, where the face is. */
async function squarePhoto(file: File, size = 800): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  c.getContext("2d")!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) * 0.3, s, s, 0, 0, size, size);
  bmp.close();
  return jpeg(c, 0.86);
}

async function put(id: string, blob: Blob) {
  const { error } = await supabase()
    .storage.from("photos")
    .upload(donorPhotoPath(id), blob, { upsert: true, contentType: "image/jpeg" });
  if (error) throw error;
}

export async function saveDonorPhoto(id: string, file: File) {
  await put(id, await squarePhoto(file));
}

/**
 * Storage has no delete rule for app users, so removing overwrites the picture
 * with a one-pixel blank: the photo itself is gone and the app shows none.
 */
export async function removeDonorPhoto(id: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  await put(id, await jpeg(c, 0.5));
}
