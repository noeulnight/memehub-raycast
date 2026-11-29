import { Meme } from "../types";

type CardTheme = "light" | "dark";

interface CardPalette {
  bg: string;
  border: string;
  badgeBg: string;
  badgeText: string;
  titleText: string;
  bodyText: string;
  accent: string;
}

const TEXT_PALETTES: Record<CardTheme, CardPalette> = {
  dark: {
    bg: "#18202c",
    border: "#2b3a4f",
    badgeBg: "#1e3a5f",
    badgeText: "#60a5fa",
    titleText: "#f3f4f6",
    bodyText: "#9ca3af",
    accent: "#3b82f6",
  },
  light: {
    bg: "#f0f6fc",
    border: "#cfe0f5",
    badgeBg: "#dbeafe",
    badgeText: "#1d4ed8",
    titleText: "#111827",
    bodyText: "#4b5563",
    accent: "#2563eb",
  },
};

const AUDIO_PALETTES: Record<CardTheme, CardPalette> = {
  dark: {
    bg: "#1e1b29",
    border: "#3b3054",
    badgeBg: "#31244d",
    badgeText: "#c084fc",
    titleText: "#f3f4f6",
    bodyText: "#9ca3af",
    accent: "#a855f7",
  },
  light: {
    bg: "#f4f1fb",
    border: "#dfd7f5",
    badgeBg: "#ede9fe",
    badgeText: "#6d28d9",
    titleText: "#111827",
    bodyText: "#4b5563",
    accent: "#7c3aed",
  },
};

const FONT_FAMILY = "-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";

/**
 * Escapes XML special characters for safe embedding inside SVG text nodes.
 */
export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function charVisualUnits(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  if (
    (code >= 0x1100 && code <= 0x11ff) ||
    (code >= 0x3000 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xff00 && code <= 0xffef)
  ) {
    return 1.85;
  }
  if (code >= 0x41 && code <= 0x5a) {
    return 1.1;
  }
  return 0.95;
}

/**
 * Wraps text into bounded lines using visual character widths so CJK and Latin text fit cleanly.
 */
export function wrapTextLines(text: string, maxUnits: number, maxLines: number): string[] {
  const paragraphs = text
    .replace(/\r\n?/gu, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (paragraphs.length === 0 || maxLines <= 0) {
    return [];
  }

  const lines: string[] = [];
  let truncated = false;

  for (let pIndex = 0; pIndex < paragraphs.length; pIndex += 1) {
    const paragraph = paragraphs[pIndex];
    let current = "";
    let currentUnits = 0;

    for (const char of paragraph) {
      const units = charVisualUnits(char);
      if (currentUnits + units > maxUnits && current.length > 0) {
        lines.push(current.trimEnd());
        if (lines.length >= maxLines) {
          truncated = true;
          break;
        }
        current = char === " " ? "" : char;
        currentUnits = char === " " ? 0 : units;
      } else {
        current += char;
        currentUnits += units;
      }
    }

    if (truncated) {
      break;
    }
    if (current.trim().length > 0) {
      lines.push(current.trimEnd());
      if (lines.length >= maxLines) {
        if (pIndex < paragraphs.length - 1) {
          truncated = true;
        }
        break;
      }
    }
  }

  if (truncated && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = `${last.slice(0, Math.max(1, last.length - 1))}…`;
  }

  return lines.slice(0, maxLines);
}

function renderTextElements(
  lines: string[],
  x: number,
  startY: number,
  lineHeight: number,
  fontSize: number,
  fill: string,
  fontWeight = 500,
): string {
  return lines
    .map((line, index) => {
      const y = startY + index * lineHeight;
      return `<text x="${x}" y="${y}" font-family="${FONT_FAMILY}" font-size="${fontSize}" font-weight="${fontWeight}" fill="${fill}">${escapeXml(line)}</text>`;
    })
    .join("");
}

function wrapCardSvg(palette: CardPalette, bodySvg: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240"><rect x="2" y="2" width="236" height="236" rx="24" fill="${palette.bg}" stroke="${palette.border}" stroke-width="3"/>${bodySvg}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/**
 * Renders a 240x240 SVG preview card for a text meme.
 */
export function buildTextMemeCard(meme: Meme, theme: CardTheme): string {
  const palette = TEXT_PALETTES[theme];
  const titleLines = wrapTextLines(meme.title, 13, 2);
  const bodyMaxLines = titleLines.length <= 1 ? 4 : 3;
  const bodyLines = wrapTextLines(meme.body_text ?? meme.description ?? "", 16.5, bodyMaxLines);

  const badge = `<rect x="18" y="18" width="66" height="26" rx="8" fill="${palette.badgeBg}"/><text x="51" y="36" font-family="${FONT_FAMILY}" font-size="14" font-weight="700" text-anchor="middle" fill="${palette.badgeText}">TEXT</text>`;
  const titleSvg = renderTextElements(titleLines, 18, 76, 32, 26, palette.titleText, 700);
  const bodyStartY = 76 + titleLines.length * 32 + 6;
  const bodySvg = renderTextElements(bodyLines, 18, bodyStartY, 26, 20, palette.bodyText, 400);

  return wrapCardSvg(palette, `${badge}${titleSvg}${bodySvg}`);
}

/**
 * Renders a 240x240 SVG preview card for an audio meme.
 */
export function buildAudioMemeCard(meme: Meme, theme: CardTheme): string {
  const palette = AUDIO_PALETTES[theme];
  const titleLines = wrapTextLines(meme.title, 12, 3);

  const badge = `<rect x="18" y="18" width="84" height="26" rx="8" fill="${palette.badgeBg}"/><path d="M29 35h4l5 4V23l-5 4h-4v8zm13-7.5a5.5 5.5 0 0 1 0 7" fill="none" stroke="${palette.badgeText}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><text x="74" y="36" font-family="${FONT_FAMILY}" font-size="14" font-weight="700" text-anchor="middle" fill="${palette.badgeText}">AUDIO</text>`;
  const titleSvg = renderTextElements(titleLines, 18, 86, 34, 28, palette.titleText, 700);

  const barHeights = [14, 26, 18, 34, 22, 30, 16, 28, 20, 12];
  const barsSvg = barHeights
    .map((height, index) => {
      const x = 18 + index * 21;
      const y = 220 - height;
      return `<rect x="${x}" y="${y}" width="12" height="${height}" rx="6" fill="${palette.accent}" opacity="0.55"/>`;
    })
    .join("");

  return wrapCardSvg(palette, `${badge}${titleSvg}${barsSvg}`);
}

/**
 * Returns light/dark SVG data URI image source for audio and text memes.
 */
export function buildMemeCardImage(meme: Meme): { source: { light: string; dark: string } } {
  if (meme.content_type === "audio") {
    return {
      source: {
        light: buildAudioMemeCard(meme, "light"),
        dark: buildAudioMemeCard(meme, "dark"),
      },
    };
  }

  return {
    source: {
      light: buildTextMemeCard(meme, "light"),
      dark: buildTextMemeCard(meme, "dark"),
    },
  };
}
