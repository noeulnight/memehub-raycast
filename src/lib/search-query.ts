import { ParsedSearchQuery } from "../types";

/**
 * Normalizes a safety rating token recognized by Memehub search syntax.
 */
export function normalizeSafetyRating(value: string): "sfw" | "nsfw" | "" {
  const lower = value.trim().toLowerCase();
  return lower === "sfw" || lower === "nsfw" ? lower : "";
}

/**
 * Formats a tag name into Memehub's inline `#tag` or `#"quoted tag"` token.
 */
export function formatTagToken(tag: string): string {
  const normalized = tag.replace(/\s/gu, "").normalize("NFC");
  return `#${/[\s"\\]/u.test(normalized) ? JSON.stringify(normalized) : normalized}`;
}

/**
 * Parses Memehub's inline search syntax:
 * - Leading `@username` -> `uploader`
 * - `#tag`, `#"quoted tag"`, `#sfw`, `#nsfw`, or standalone `sfw`/`nsfw` -> `tags` / `safetyRating`
 * - Remaining words -> `text`
 */
export function parseSearchQuery(raw: string): ParsedSearchQuery {
  const trimmed = raw.trim();
  const uploaderMatch = /^@(\S+)(?:\s+|$)/u.exec(trimmed);
  const uploader = uploaderMatch?.[1] ?? "";
  const rest = uploaderMatch ? trimmed.slice(uploaderMatch[0].length) : trimmed;

  const tags: string[] = [];
  let safetyRating: "sfw" | "nsfw" | "" = "";

  const text = rest
    .replace(
      /(^|\s)(?:#("(?:\\.|[^"\\])*"|\S+)|(sfw|nsfw)(?=\s|$))/giu,
      (match, prefix: string, hashToken?: string, bareSafety?: string) => {
        if (bareSafety) {
          safetyRating = normalizeSafetyRating(bareSafety);
          return prefix;
        }
        if (!hashToken) {
          return match;
        }

        let value = hashToken;
        if (hashToken.startsWith('"')) {
          try {
            value = JSON.parse(hashToken) as string;
          } catch {
            return match;
          }
        }

        value = value.replace(/\s/gu, "").normalize("NFC");
        if (!value) {
          return match;
        }

        const rating = normalizeSafetyRating(value);
        if (rating) {
          safetyRating = rating;
        } else {
          tags.push(value);
        }
        return prefix;
      },
    )
    .trim();

  return {
    uploader,
    tags: [...new Set(tags)],
    text,
    ...(safetyRating ? { safetyRating } : {}),
  };
}
