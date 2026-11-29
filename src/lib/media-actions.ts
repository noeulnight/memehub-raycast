import { Clipboard, environment, showHUD, showInFinder, showToast, Toast } from "@raycast/api";
import { constants as fsConstants } from "node:fs";
import { access, mkdir, readdir, rename, stat, unlink, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Meme, MemeWithMedia } from "../types";
import { fetchMemeMedia, getMemeShareUrl } from "./api";

const CACHE_DIR = path.join(environment.supportPath, "media-cache");
const MAX_CACHE_FILES = 60;

const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
};

/**
 * Resolves a file extension from MIME type first, falling back to URL pathname.
 */
export function extensionFromMimeOrUrl(mimeType: string | null, url: string): string {
  const normalizedMime = (mimeType ?? "").split(";")[0].trim().toLowerCase();
  if (normalizedMime && MIME_TO_EXT[normalizedMime]) {
    return MIME_TO_EXT[normalizedMime];
  }
  try {
    const ext = path.extname(new URL(url).pathname).replace(/^\./u, "").toLowerCase();
    if (ext && /^[a-z0-9]{1,8}$/u.test(ext)) {
      return ext;
    }
  } catch {
    // Ignore invalid URL
  }
  return "bin";
}

/**
 * Sanitizes a meme title into a filesystem-safe filename base.
 */
export function sanitizeFileName(name: string): string {
  const withoutControls = Array.from(name.trim(), (char) => (char.charCodeAt(0) < 32 ? "_" : char)).join("");
  const cleaned = withoutControls
    .replace(/[<>:"/\\|?*]/gu, "_")
    .replace(/\s+/gu, " ")
    .slice(0, 80)
    .trim();
  return cleaned || "meme";
}

async function resolveOriginalUrl(meme: MemeWithMedia): Promise<string> {
  const media = meme.media ?? (await fetchMemeMedia(meme.id));
  return media.original.url;
}

async function fetchBinary(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download media (${response.status} ${response.statusText})`);
  }
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

async function pruneCacheDirectory(): Promise<void> {
  try {
    const entries = await readdir(CACHE_DIR);
    if (entries.length <= MAX_CACHE_FILES) {
      return;
    }

    const withStats = await Promise.all(
      entries.map(async (entry) => {
        const fullPath = path.join(CACHE_DIR, entry);
        try {
          const info = await stat(fullPath);
          return info.isFile() ? { fullPath, mtimeMs: info.mtimeMs } : null;
        } catch {
          return null;
        }
      }),
    );

    const files = withStats
      .filter((item): item is { fullPath: string; mtimeMs: number } => item !== null)
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    const stale = files.slice(MAX_CACHE_FILES);
    await Promise.all(stale.map((item) => unlink(item.fullPath).catch(() => undefined)));
  } catch {
    // Best-effort cache pruning
  }
}

/**
 * Downloads the meme's original media to Raycast's support cache directory and returns the file path.
 * Cached files are kept on disk so clipboard file references remain valid.
 */
export async function downloadToCache(meme: MemeWithMedia): Promise<string> {
  if (meme.content_type === "text") {
    throw new Error("Text memes do not have downloadable media files.");
  }

  const originalUrl = await resolveOriginalUrl(meme);
  const ext = extensionFromMimeOrUrl(meme.mime_type, originalUrl);
  const filePath = path.join(CACHE_DIR, `${meme.id}-r${meme.content_revision}.${ext}`);

  await mkdir(CACHE_DIR, { recursive: true });

  try {
    const existing = await stat(filePath);
    if (existing.isFile() && existing.size > 0) {
      const now = new Date();
      await utimes(filePath, now, now).catch(() => undefined);
      return filePath;
    }
  } catch {
    // Cache miss
  }

  const data = await fetchBinary(originalUrl);
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, data);
  await rename(tempPath, filePath);
  void pruneCacheDirectory();
  return filePath;
}

async function resolveUniqueDestination(dir: string, baseName: string, ext: string): Promise<string> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const suffix = attempt === 0 ? "" : ` (${attempt})`;
    const candidate = path.join(dir, `${baseName}${suffix}.${ext}`);
    try {
      await access(candidate, fsConstants.F_OK);
    } catch {
      return candidate;
    }
  }
  return path.join(dir, `${baseName}-${Date.now()}.${ext}`);
}

/**
 * Copies a meme (text or original media file) to the system clipboard.
 */
export async function copyMemeToClipboard(meme: MemeWithMedia): Promise<void> {
  if (meme.content_type === "text") {
    await Clipboard.copy(meme.body_text ?? meme.title);
    await showHUD("Copied text meme to clipboard");
    return;
  }

  const toast = await showToast({ style: Toast.Style.Animated, title: "Preparing meme..." });
  try {
    const filePath = await downloadToCache(meme);
    await Clipboard.copy({ file: filePath });
    await toast.hide();
    await showHUD(`Copied "${meme.title}" to clipboard`);
  } catch (error) {
    toast.style = Toast.Style.Failure;
    toast.title = "Failed to copy meme";
    toast.message = error instanceof Error ? error.message : String(error);
  }
}

/**
 * Pastes a meme (text or original media file) into the frontmost application.
 */
export async function pasteMemeToActiveApp(meme: MemeWithMedia): Promise<void> {
  if (meme.content_type === "text") {
    await Clipboard.paste(meme.body_text ?? meme.title);
    await showHUD("Pasted text meme");
    return;
  }

  const toast = await showToast({ style: Toast.Style.Animated, title: "Preparing meme to paste..." });
  try {
    const filePath = await downloadToCache(meme);
    await Clipboard.paste({ file: filePath });
    await toast.hide();
    await showHUD(`Pasted "${meme.title}"`);
  } catch (error) {
    toast.style = Toast.Style.Failure;
    toast.title = "Failed to paste meme";
    toast.message = error instanceof Error ? error.message : String(error);
  }
}

/**
 * Downloads the meme (media original or `.txt` for text memes) into `~/Downloads`.
 */
export async function downloadMemeToDownloads(meme: MemeWithMedia): Promise<void> {
  const toast = await showToast({ style: Toast.Style.Animated, title: "Downloading meme..." });
  try {
    const downloadsDir = path.join(os.homedir(), "Downloads");
    await mkdir(downloadsDir, { recursive: true });
    const safeTitle = sanitizeFileName(meme.title);

    let destPath: string;
    if (meme.content_type === "text") {
      destPath = await resolveUniqueDestination(downloadsDir, safeTitle, "txt");
      await writeFile(destPath, meme.body_text ?? meme.title, "utf8");
    } else {
      const originalUrl = await resolveOriginalUrl(meme);
      const ext = extensionFromMimeOrUrl(meme.mime_type, originalUrl);
      destPath = await resolveUniqueDestination(downloadsDir, safeTitle, ext);
      const data = await fetchBinary(originalUrl);
      await writeFile(destPath, data);
    }

    toast.style = Toast.Style.Success;
    toast.title = "Downloaded meme";
    toast.message = path.basename(destPath);
    toast.primaryAction = {
      title: "Show in Finder",
      onAction: () => {
        void showInFinder(destPath);
      },
    };
  } catch (error) {
    toast.style = Toast.Style.Failure;
    toast.title = "Download failed";
    toast.message = error instanceof Error ? error.message : String(error);
  }
}

/**
 * Copies the direct original media URL of a non-text meme.
 */
export async function copyMediaUrl(meme: MemeWithMedia): Promise<void> {
  if (meme.content_type === "text") {
    return;
  }
  const toast = await showToast({ style: Toast.Style.Animated, title: "Fetching media URL..." });
  try {
    const url = await resolveOriginalUrl(meme);
    await Clipboard.copy(url);
    await toast.hide();
    await showHUD("Copied media URL");
  } catch (error) {
    toast.style = Toast.Style.Failure;
    toast.title = "Failed to copy media URL";
    toast.message = error instanceof Error ? error.message : String(error);
  }
}

/**
 * Copies the Memehub detail permalink (`https://meme.lth.so/?meme=<id>`).
 */
export async function copyShareUrl(meme: Meme): Promise<void> {
  await Clipboard.copy(getMemeShareUrl(meme.id));
  await showHUD("Copied Memehub share URL");
}
