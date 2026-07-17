import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

export type SavedImage = {
  /** Web-servable path, e.g. /uploads/<uuid>.jpg */
  imagePath: string;
  /** Base64-encoded JPEG downscaled to <=1024px on the long edge. */
  base64: string;
  /** Media type of the base64 payload. */
  mediaType: "image/jpeg";
};

/**
 * Persist the original upload to /public/uploads/<uuid>.jpg and produce a
 * downscaled (max 1024px long edge) JPEG copy as base64 for the vision API.
 */
export async function saveAndResize(input: Buffer): Promise<SavedImage> {
  await mkdir(UPLOAD_DIR, { recursive: true });

  const id = randomUUID();
  const fileName = `${id}.jpg`;
  const filePath = path.join(UPLOAD_DIR, fileName);

  // Normalize the original to a rotation-corrected JPEG before saving so the
  // stored file is consistent regardless of the source format.
  const original = await sharp(input).rotate().jpeg({ quality: 90 }).toBuffer();
  await writeFile(filePath, original);

  const resized = await sharp(original)
    .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();

  return {
    imagePath: `/uploads/${fileName}`,
    base64: resized.toString("base64"),
    mediaType: "image/jpeg",
  };
}
