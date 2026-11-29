import { Action, ActionPanel, Icon, List } from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { useRef, useState } from "react";
import { MemeGrid } from "./components/MemeGrid";
import { fetchTags, getTagUrl } from "./lib/api";
import { formatTagToken } from "./lib/search-query";

const TAGS_PAGE_SIZE = 50;

export default function BrowseTagsCommand() {
  const [searchText, setSearchText] = useState("");
  const abortable = useRef<AbortController | null>(null);

  const {
    isLoading,
    data: tags,
    error,
    pagination,
    revalidate,
  } = usePromise(
    (query: string) => async (options: { page: number; cursor?: string }) => {
      const response = await fetchTags(
        {
          q: query,
          limit: TAGS_PAGE_SIZE,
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
    [searchText],
    { abortable },
  );

  return (
    <List
      isLoading={isLoading}
      filtering={false}
      throttle={true}
      searchText={searchText}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder="Search Memehub tags..."
      pagination={pagination}
    >
      {error ? (
        <List.EmptyView
          icon={Icon.ExclamationMark}
          title="Could Not Load Tags"
          description={error.message}
          actions={
            <ActionPanel>
              <Action title="Retry" icon={Icon.ArrowClockwise} onAction={revalidate} />
            </ActionPanel>
          }
        />
      ) : (
        tags?.map((tag) => (
          <List.Item
            key={tag.id}
            icon={Icon.Tag}
            title={`#${tag.name}`}
            accessories={[{ text: `${tag.meme_count} memes` }]}
            actions={
              <ActionPanel>
                <Action.Push
                  title="Browse Memes with Tag"
                  icon={Icon.AppWindowGrid3x3}
                  target={<MemeGrid lockedTag={tag.name} navigationTitle={`#${tag.name}`} />}
                />
                <Action.CopyToClipboard title="Copy Tag" content={formatTagToken(tag.name)} />
                <Action.OpenInBrowser title="Open in Memehub" url={getTagUrl(tag.name)} />
              </ActionPanel>
            }
          />
        ))
      )}
    </List>
  );
}
