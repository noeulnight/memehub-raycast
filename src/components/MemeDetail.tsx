import { Color, Detail, Icon } from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { fetchMemeMedia, isHttpUrl } from "../lib/api";
import { MemeWithMedia } from "../types";
import { MemeActions, MemeFilterTarget } from "./MemeActions";

interface MemeDetailProps {
  meme: MemeWithMedia;
  onFilter?: (target: MemeFilterTarget) => void;
}

function buildMarkdown(meme: MemeWithMedia): string {
  const sections: string[] = [`# ${meme.title}`];

  if (meme.content_type === "image") {
    const displayUrl = meme.media?.original.url || meme.media?.thumbnail.url;
    if (displayUrl) {
      sections.push(`![${meme.title}](${displayUrl})`);
    } else {
      sections.push("_Loading image preview..._");
    }
  } else if (meme.content_type === "text") {
    const body = (meme.body_text ?? "").trim();
    if (body) {
      const quoted = body
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
      sections.push(quoted);
    }
  } else if (meme.content_type === "audio") {
    const audioUrl = meme.media?.original.url;
    sections.push(
      audioUrl
        ? `**Audio Meme** — Copy or download to play.\n\n\`${audioUrl}\``
        : "**Audio Meme** — Copy or download to play.",
    );
  }

  if (meme.description) {
    sections.push(`## Description\n${meme.description}`);
  }

  if (meme.extracted_text) {
    sections.push(`## Extracted Text\n\`\`\`\n${meme.extracted_text}\n\`\`\``);
  }

  return sections.join("\n\n");
}

function safetyBadge(rating: string): { text: string; color: Color } {
  const lower = rating.toLowerCase();
  if (lower === "sfw") {
    return { text: "SFW", color: Color.Green };
  }
  if (lower === "nsfw") {
    return { text: "NSFW", color: Color.Red };
  }
  return { text: rating.toUpperCase() || "UNKNOWN", color: Color.SecondaryText };
}

/**
 * Detail view for an individual Memehub meme, showing preview, description, OCR text, and metadata.
 */
export function MemeDetail({ meme, onFilter }: MemeDetailProps) {
  const shouldFetchMedia = meme.content_type !== "text" && !meme.media;

  const { data: fetchedMedia, isLoading } = usePromise(async (id: string) => fetchMemeMedia(id), [meme.id], {
    execute: shouldFetchMedia,
  });

  const resolvedMeme: MemeWithMedia = fetchedMedia ? { ...meme, media: fetchedMedia } : meme;
  const safety = safetyBadge(resolvedMeme.safety_rating);
  const createdDate = new Date(resolvedMeme.created_at);
  const createdLabel = Number.isNaN(createdDate.getTime()) ? resolvedMeme.created_at : createdDate.toLocaleDateString();

  return (
    <Detail
      isLoading={isLoading}
      navigationTitle={resolvedMeme.title}
      markdown={buildMarkdown(resolvedMeme)}
      metadata={
        <Detail.Metadata>
          <Detail.Metadata.Label
            title="Type"
            text={
              resolvedMeme.mime_type
                ? `${resolvedMeme.content_type} (${resolvedMeme.mime_type})`
                : resolvedMeme.content_type
            }
          />
          {resolvedMeme.width && resolvedMeme.height ? (
            <Detail.Metadata.Label title="Dimensions" text={`${resolvedMeme.width} × ${resolvedMeme.height}`} />
          ) : null}
          <Detail.Metadata.TagList title="Safety">
            <Detail.Metadata.TagList.Item text={safety.text} color={safety.color} />
          </Detail.Metadata.TagList>
          {resolvedMeme.pack_name ? (
            <Detail.Metadata.Label title="Pack" text={resolvedMeme.pack_name} icon={Icon.Folder} />
          ) : null}
          <Detail.Metadata.Label
            title="Uploader"
            text={
              resolvedMeme.created_by_username
                ? `${resolvedMeme.created_by_name} (@${resolvedMeme.created_by_username})`
                : resolvedMeme.created_by_name
            }
            icon={Icon.Person}
          />
          {resolvedMeme.tags.length > 0 ? (
            <Detail.Metadata.TagList title="Tags">
              {resolvedMeme.tags.map((tag) => (
                <Detail.Metadata.TagList.Item key={tag} text={`#${tag}`} color={Color.Blue} />
              ))}
            </Detail.Metadata.TagList>
          ) : null}
          {isHttpUrl(resolvedMeme.source_url) ? (
            <Detail.Metadata.Link
              title="Source"
              target={resolvedMeme.source_url}
              text={resolvedMeme.source_name || resolvedMeme.source_url}
            />
          ) : resolvedMeme.source_name || resolvedMeme.source_author ? (
            <Detail.Metadata.Label
              title="Source"
              text={[resolvedMeme.source_name, resolvedMeme.source_author].filter(Boolean).join(" — ")}
            />
          ) : null}
          <Detail.Metadata.Label title="Created" text={createdLabel} icon={Icon.Calendar} />
        </Detail.Metadata>
      }
      actions={<MemeActions meme={resolvedMeme} inDetail onFilter={onFilter} />}
    />
  );
}
