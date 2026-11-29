# Memehub for Raycast

Search, preview, copy, paste, and download memes from [Memehub](https://meme.lth.so) directly inside Raycast.

![Memehub for Raycast demo](./docs/demo.jpg)

## Commands

- **Search Memes**: Dense grid view for searching and using image, GIF, audio, and text memes with cursor pagination and filters.
- **Browse Tags**: Search Memehub tags sorted by popularity and open a filtered meme grid for any tag.
- **Browse Packs**: Browse meme packs and open a filtered meme grid for any pack.

## Search Syntax

Supports the same inline query syntax as `meme.lth.so`:

- `@username` — filter by uploader (e.g. `@comjun04`)
- `#tag` or `#"quoted tag"` — filter by tag
- `#sfw` / `#nsfw` (or `sfw` / `nsfw`) — filter by safety rating
- Plain text — full-text search across titles, descriptions, and OCR text

## Actions

- Copy meme (image/GIF/audio file or text body) to clipboard
- Paste meme directly into the frontmost application
- View full meme details, AI description, OCR extracted text, and metadata (`Cmd+D` / `Ctrl+D`)
- Copy original media URL or Memehub share URL (`https://meme.lth.so/?meme=<id>`)
- Download meme to `~/Downloads`
- Filter by pack, uploader, or tag

## Preferences

- **Primary Action**: Choose whether `Enter` copies to clipboard (`copy`, default) or pastes to the active app (`paste`).
- **Grid Columns**: Number of columns in the meme grid (`4`–`8`, default `8`).
- **Show Titles**: Optionally display titles below meme tiles (off by default to fit more rows on screen).
- **Memehub Base URL**: Base URL of the Memehub instance (default `https://meme.lth.so`).

## Local Development

```bash
npm install
npm run dev
```

To lint and build:

```bash
npm run lint
npm run build
```
