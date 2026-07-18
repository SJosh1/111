import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

export type SavedImage = {
  /** Web-servable path, e.g. /uploads/<uuid>.jpg */
  imagePath: string;
  /** Base64-encoded JPEG for the vision API. */
  base64: string;
  mediaType: "image/jpeg";
};

/**
 * Persist an already-downscaled JPEG (the client shrinks it to <=1024px before
 * upload) and return its path plus a base64 copy for the vision API. No server
 * image library needed.
 */
export async function saveImage(input: Buffer): Promise<SavedImage> {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const fileName = `${randomUUID()}.jpg`;
  await writeFile(path.join(UPLOAD_DIR, fileName), input);
  return {
    imagePath: `/uploads/${fileName}`,
    base64: input.toString("base64"),
    mediaType: "image/jpeg",
  };
}
