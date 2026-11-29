import { getPreferenceValues } from "@raycast/api";
import {
  ContentType,
  ExtensionPreferences,
  Meme,
  MemeMedia,
  MemesResponse,
  MemeWithMedia,
  PacksResponse,
  TagsResponse,
} from "../types";
import { normalizeSafetyRating, parseSearchQuery } from "./search-query";

const DEFAULT_BASE_URL = "https://meme.lth.so";
const DEFAULT_MEDIA_TTL_MS = 10 * 60 * 1000;
const EXPIRY_SAFETY_MARGIN_MS = 60 * 1000;
const MEDIA_CONCURRENCY = 12;

interface MediaCacheEntry {
  media: MemeMedia;
  expiresAtMs: number;
}

const mediaCache = new Map<string, MediaCacheEntry>();
const inFlightMedia = new Map<string, Promise<MemeMedia>>();

/**
 * Checks whether a string is a valid HTTP or HTTPS URL.
 */
export function isHttpUrl(value: string | null | undefined): value is string {
  if (!value) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Returns the configured Memehub base URL without a trailing slash.
 */
export function getBaseUrl(): string {
  const { baseUrl } = getPreferenceValues<ExtensionPreferences>();
  const candidate = (baseUrl ?? "").trim().replace(/\/+$/u, "");
  if (candidate && isHttpUrl(candidate)) {
    return candidate;
  }
  return DEFAULT_BASE_URL;
}

/**
 * Builds the canonical web permalink for a meme detail modal.
 */
export function getMemeShareUrl(memeId: string): string {
  return `${getBaseUrl()}/?meme=${encodeURIComponent(memeId)}`;
}

/**
 * Builds the web permalink for browsing a tag on Memehub.
 */
export function getTagUrl(tagName: string): string {
  return `${getBaseUrl()}/?tag=${encodeURIComponent(tagName)}`;
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    signal,
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    let detail = response.statusText || `HTTP ${response.status}`;
    try {
      const errBody = (await response.json()) as { error?: string; message?: string };
      if (errBody?.error) {
        detail = errBody.error;
      } else if (errBody?.message) {
        detail = errBody.message;
      }
    } catch {
      // Ignore non-JSON error bodies
    }
    throw new Error(`Memehub API error (${response.status}): ${detail}`);
  }

  return (await response.json()) as T;
}

export interface FetchMemesParams {
  query?: string;
  limit?: number;
  cursor?: string | null;
  tag?: string;
  packId?: string;
  contentType?: ContentType | "";
  uploader?: string;
  safetyRating?: "sfw" | "nsfw" | "";
}

/**
 * Fetches a page of memes from Memehub using its search syntax and optional filters.
 */
export async function fetchMemes(params: FetchMemesParams, signal?: AbortSignal): Promise<MemesResponse> {
  const parsed = parseSearchQuery(params.query ?? "");
  const searchParams = new URLSearchParams();

  searchParams.set("limit", String(params.limit ?? 24));

  const extraTag = params.tag && !normalizeSafetyRating(params.tag) ? params.tag : "";
  const combinedTags = [...new Set([extraTag, ...parsed.tags].filter(Boolean))];
  for (const tag of combinedTags) {
    searchParams.append("tag", tag);
  }

  const safetyRating =
    normalizeSafetyRating(params.safetyRating ?? "") ||
    normalizeSafetyRating(params.tag ?? "") ||
    parsed.safetyRating ||
    "";
  if (safetyRating) {
    searchParams.set("safety_rating", safetyRating);
  }

  if (parsed.text) {
    searchParams.set("q", parsed.text);
  }

  const uploader = params.uploader || parsed.uploader;
  if (uploader) {
    searchParams.set("uploader", uploader);
  }

  if (params.packId) {
    searchParams.set("pack", params.packId);
  }

  if (params.contentType) {
    searchParams.set("content_type", params.contentType);
  }

  if (params.cursor) {
    searchParams.set("cursor", params.cursor);
  }

  const data = await fetchJson<MemesResponse>(`${getBaseUrl()}/api/memes?${searchParams.toString()}`, signal);
  if (!Array.isArray(data?.items) || (data.next_cursor !== null && typeof data.next_cursor !== "string")) {
    throw new Error("Memehub returned an unexpected memes response.");
  }

  return data;
}

function validateMediaPayload(payload: MemeMedia): MemeMedia {
  if (!payload?.original || !payload?.thumbnail) {
    throw new Error("Memehub media response is missing asset URLs.");
  }
  for (const asset of [payload.original, payload.thumbnail]) {
    if (!isHttpUrl(asset.url)) {
      throw new Error("Memehub returned an invalid media URL.");
    }
    if (asset.expires_at !== undefined && !Number.isFinite(Date.parse(asset.expires_at))) {
      throw new Error("Memehub returned an invalid media expiration timestamp.");
    }
  }
  return payload;
}

function computeCacheExpiryMs(media: MemeMedia): number {
  const expiries = [media.original.expires_at, media.thumbnail.expires_at]
    .filter((value): value is string => Boolean(value))
    .map((value) => Date.parse(value))
    .filter((ms) => Number.isFinite(ms));

  if (expiries.length > 0) {
    return Math.min(...expiries) - EXPIRY_SAFETY_MARGIN_MS;
  }
  return Date.now() + DEFAULT_MEDIA_TTL_MS;
}

/**
 * Fetches media URLs for a single non-text meme with TTL caching and in-flight deduplication.
 */
export async function fetchMemeMedia(memeId: string, signal?: AbortSignal): Promise<MemeMedia> {
  const cached = mediaCache.get(memeId);
  if (cached && cached.expiresAtMs > Date.now()) {
    return cached.media;
  }

  const existing = inFlightMedia.get(memeId);
  if (existing) {
    return existing;
  }

  const request = fetchJson<MemeMedia>(`${getBaseUrl()}/api/memes/${encodeURIComponent(memeId)}/media`, signal)
    .then((raw) => {
      const validated = validateMediaPayload(raw);
      mediaCache.set(memeId, {
        media: validated,
        expiresAtMs: computeCacheExpiryMs(validated),
      });
      return validated;
    })
    .finally(() => {
      inFlightMedia.delete(memeId);
    });

  inFlightMedia.set(memeId, request);
  return request;
}

/**
 * Attaches resolved media URLs to a list of memes, skipping text memes and isolating per-item errors.
 */
export async function hydrateMemesWithMedia(memes: Meme[], signal?: AbortSignal): Promise<MemeWithMedia[]> {
  const results: MemeWithMedia[] = memes.map((meme) => ({ ...meme }));
  const pendingIndices = memes
    .map((meme, index) => ({ meme, index }))
    .filter(({ meme }) => meme.content_type !== "text");

  let cursor = 0;
  async function worker(): Promise<void> {
    while (cursor < pendingIndices.length) {
      if (signal?.aborted) {
        return;
      }
      const next = pendingIndices[cursor];
      cursor += 1;
      try {
        const media = await fetchMemeMedia(next.meme.id, signal);
        results[next.index] = { ...next.meme, media };
      } catch {
        // Leave media undefined if a single item fails so the rest of the grid still renders.
      }
    }
  }

  const workerCount = Math.min(MEDIA_CONCURRENCY, pendingIndices.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

/**
 * Fetches tags sorted by popularity, optionally filtered by query string.
 */
export async function fetchTags(
  params: { q?: string; limit?: number; cursor?: string | null },
  signal?: AbortSignal,
): Promise<TagsResponse> {
  const searchParams = new URLSearchParams();
  searchParams.set("limit", String(params.limit ?? 50));
  if (params.q?.trim()) {
    searchParams.set("q", params.q.trim());
  }
  if (params.cursor) {
    searchParams.set("cursor", params.cursor);
  }

  const data = await fetchJson<TagsResponse>(`${getBaseUrl()}/api/tags?${searchParams.toString()}`, signal);
  if (!Array.isArray(data?.items)) {
    throw new Error("Memehub returned an unexpected tags response.");
  }
  return data;
}

/**
 * Fetches meme packs from Memehub.
 */
export async function fetchPacks(
  params: { limit?: number; cursor?: string | null },
  signal?: AbortSignal,
): Promise<PacksResponse> {
  const searchParams = new URLSearchParams();
  searchParams.set("limit", String(params.limit ?? 50));
  if (params.cursor) {
    searchParams.set("cursor", params.cursor);
  }

  const data = await fetchJson<PacksResponse>(`${getBaseUrl()}/api/packs?${searchParams.toString()}`, signal);
  if (!Array.isArray(data?.items)) {
    throw new Error("Memehub returned an unexpected packs response.");
  }
  return data;
}
