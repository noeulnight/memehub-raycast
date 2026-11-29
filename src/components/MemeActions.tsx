import { Action, ActionPanel, Clipboard, getPreferenceValues, Icon, Keyboard, showHUD } from "@raycast/api";
import { ReactNode } from "react";
import { getMemeShareUrl, isHttpUrl } from "../lib/api";
import {
  copyMediaUrl,
  copyMemeToClipboard,
  copyShareUrl,
  downloadMemeToDownloads,
  pasteMemeToActiveApp,
} from "../lib/media-actions";
import { ExtensionPreferences, MemeWithMedia } from "../types";

export interface MemeFilterTarget {
  initialSearchText?: string;
  lockedPack?: { id: string; name: string };
  lockedTag?: string;
  navigationTitle?: string;
}

interface MemeActionsProps {
  meme: MemeWithMedia;
  inDetail?: boolean;
  detailTarget?: ReactNode;
  onFilter?: (target: MemeFilterTarget) => void;
  onRetry?: () => void;
}

function crossShortcut(modifiers: Keyboard.KeyModifier[], key: Keyboard.KeyEquivalent): Keyboard.Shortcut {
  return {
    macOS: { modifiers: ["cmd", ...modifiers], key },
    Windows: { modifiers: ["ctrl", ...modifiers], key },
  };
}

/**
 * Shared ActionPanel for meme grid items and the meme detail view.
 */
export function MemeActions({ meme, inDetail = false, detailTarget, onFilter, onRetry }: MemeActionsProps) {
  const { primaryAction = "copy" } = getPreferenceValues<ExtensionPreferences>();

  const copyLabel = meme.content_type === "text" ? "Copy Text" : "Copy Meme";
  const pasteLabel = meme.content_type === "text" ? "Paste Text" : "Paste Meme";

  const copyAction = (
    <Action
      key="copy"
      title={copyLabel}
      icon={Icon.Clipboard}
      onAction={() => {
        void copyMemeToClipboard(meme);
      }}
    />
  );

  const pasteAction = (
    <Action
      key="paste"
      title={pasteLabel}
      icon={Icon.Document}
      onAction={() => {
        void pasteMemeToActiveApp(meme);
      }}
    />
  );

  const orderedPrimaryActions = primaryAction === "paste" ? [pasteAction, copyAction] : [copyAction, pasteAction];
  const hasFilterActions = Boolean(onFilter && (meme.pack_id || meme.created_by_username || meme.tags.length > 0));

  return (
    <ActionPanel title={meme.title}>
      <ActionPanel.Section title="Use Meme">
        {orderedPrimaryActions}
        {!inDetail && detailTarget ? (
          <Action.Push title="View Details" icon={Icon.Eye} shortcut={crossShortcut([], "d")} target={detailTarget} />
        ) : null}
        {meme.content_type !== "text" ? (
          <Action
            title="Copy Media URL"
            icon={Icon.Link}
            shortcut={crossShortcut(["shift"], "c")}
            onAction={() => {
              void copyMediaUrl(meme);
            }}
          />
        ) : null}
        <Action
          title="Copy Share URL"
          icon={Icon.Globe}
          shortcut={crossShortcut(["shift"], "u")}
          onAction={() => {
            void copyShareUrl(meme);
          }}
        />
        <Action
          title="Download to Downloads"
          icon={Icon.Download}
          shortcut={crossShortcut(["shift"], "d")}
          onAction={() => {
            void downloadMemeToDownloads(meme);
          }}
        />
        <Action.OpenInBrowser
          title="Open in Memehub"
          url={getMemeShareUrl(meme.id)}
          shortcut={crossShortcut([], "o")}
        />
      </ActionPanel.Section>

      {meme.extracted_text || meme.description || isHttpUrl(meme.source_url) ? (
        <ActionPanel.Section title="Metadata">
          {meme.extracted_text ? (
            <Action
              title="Copy Extracted Text"
              icon={Icon.Text}
              onAction={async () => {
                await Clipboard.copy(meme.extracted_text);
                await showHUD("Copied extracted text");
              }}
            />
          ) : null}
          {meme.description ? (
            <Action
              title="Copy Description"
              icon={Icon.Paragraph}
              onAction={async () => {
                await Clipboard.copy(meme.description);
                await showHUD("Copied description");
              }}
            />
          ) : null}
          {isHttpUrl(meme.source_url) ? <Action.OpenInBrowser title="Open Source URL" url={meme.source_url} /> : null}
        </ActionPanel.Section>
      ) : null}

      {hasFilterActions && onFilter ? (
        <ActionPanel.Section title="Filter">
          {meme.pack_id && meme.pack_name ? (
            <Action
              title={`Filter by Pack: ${meme.pack_name}`}
              icon={Icon.Folder}
              onAction={() =>
                onFilter({
                  lockedPack: { id: meme.pack_id!, name: meme.pack_name! },
                  navigationTitle: meme.pack_name!,
                })
              }
            />
          ) : null}
          {meme.created_by_username ? (
            <Action
              title={`Filter by @${meme.created_by_username}`}
              icon={Icon.Person}
              onAction={() =>
                onFilter({
                  initialSearchText: `@${meme.created_by_username}`,
                  navigationTitle: `@${meme.created_by_username}`,
                })
              }
            />
          ) : null}
          {meme.tags.length > 0 ? (
            <ActionPanel.Submenu title="Filter by Tag" icon={Icon.Tag}>
              {meme.tags.map((tag) => (
                <Action
                  key={tag}
                  title={`#${tag}`}
                  onAction={() =>
                    onFilter({
                      lockedTag: tag,
                      navigationTitle: `#${tag}`,
                    })
                  }
                />
              ))}
            </ActionPanel.Submenu>
          ) : null}
        </ActionPanel.Section>
      ) : null}

      {onRetry ? (
        <ActionPanel.Section>
          <Action
            title="Refresh"
            icon={Icon.ArrowClockwise}
            shortcut={Keyboard.Shortcut.Common.Refresh}
            onAction={onRetry}
          />
        </ActionPanel.Section>
      ) : null}
    </ActionPanel>
  );
}
