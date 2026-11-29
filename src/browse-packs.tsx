import { Action, ActionPanel, Icon, List } from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { useRef } from "react";
import { MemeGrid } from "./components/MemeGrid";
import { fetchPacks, isHttpUrl } from "./lib/api";

const PACKS_PAGE_SIZE = 50;

export default function BrowsePacksCommand() {
  const abortable = useRef<AbortController | null>(null);

  const {
    isLoading,
    data: packs,
    error,
    pagination,
    revalidate,
  } = usePromise(
    () => async (options: { page: number; cursor?: string }) => {
      const response = await fetchPacks(
        {
          limit: PACKS_PAGE_SIZE,
          cursor: options.cursor ?? null,
        },
        abortable.current?.signal,
      );
      return {
        data: response.items,
        hasMore: Boolean(response.next_cursor),
        cursor: response.next_cursor ?? undefined,
      };
    },
    [],
    { abortable },
  );

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Filter packs..." pagination={pagination}>
      {error ? (
        <List.EmptyView
          icon={Icon.ExclamationMark}
          title="Could Not Load Packs"
          description={error.message}
          actions={
            <ActionPanel>
              <Action title="Retry" icon={Icon.ArrowClockwise} onAction={revalidate} />
            </ActionPanel>
          }
        />
      ) : (
        packs?.map((pack) => (
          <List.Item
            key={pack.id}
            icon={Icon.Folder}
            title={pack.name}
            subtitle={isHttpUrl(pack.source_url) ? pack.source_url : undefined}
            accessories={[{ text: `${pack.meme_count} memes` }]}
            actions={
              <ActionPanel>
                <Action.Push
                  title="Browse Pack Memes"
                  icon={Icon.AppWindowGrid3x3}
                  target={<MemeGrid lockedPack={{ id: pack.id, name: pack.name }} navigationTitle={pack.name} />}
                />
                {isHttpUrl(pack.source_url) ? (
                  <Action.OpenInBrowser title="Open Source URL" url={pack.source_url} />
                ) : null}
              </ActionPanel>
            }
          />
        ))
      )}
    </List>
  );
}
