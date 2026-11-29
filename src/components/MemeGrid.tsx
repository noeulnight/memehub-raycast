import { Action, ActionPanel, getPreferenceValues, Grid, Icon, useNavigation } from "@raycast/api";
import { useCachedPromise, usePromise } from "@raycast/utils";
import { useMemo, useRef, useState } from "react";
import { fetchMemes, fetchPacks, fetchTags, hydrateMemesWithMedia } from "../lib/api";
import { buildMemeCardImage } from "../lib/card-svg";
import { ContentType, ExtensionPreferences, MemeWithMedia } from "../types";
import { MemeActions, MemeFilterTarget } from "./MemeActions";
import { MemeDetail } from "./MemeDetail";

const PAGE_SIZE = 56;

interface ParsedDropdownFilter {
  contentType: ContentType | "";
  packId: string;
  tag: string;
}

function parseDropdownValue(value: string): ParsedDropdownFilter {
  if (value.startsWith("type:")) {
    return { contentType: value.slice("type:".length) as ContentType, packId: "", tag: "" };
  }
  if (value.startsWith("pack:")) {
    return { contentType: "", packId: value.slice("pack:".length), tag: "" };
  }
  if (value.startsWith("tag:")) {
    return { contentType: "", packId: "", tag: value.slice("tag:".length) };
  }
  return { contentType: "", packId: "", tag: "" };
}

function resolveGridColumns(raw?: string): number {
  const parsed = Number.parseInt(raw ?? "8", 10);
  if (Number.isNaN(parsed)) {
    return 8;
  }
  return Math.min(8, Math.max(4, parsed));
}

function buildGridItemContent(meme: MemeWithMedia): Grid.Item.Props["content"] {
  if (meme.content_type === "audio" || meme.content_type === "text") {
    return buildMemeCardImage(meme);
  }
  return meme.media?.thumbnail.url || meme.media?.original.url || Icon.Image;
}

/**
 * Searchable, paginated meme grid supporting Memehub's `@user`, `#tag`, `#sfw` syntax and dropdown filters.
 */
export function MemeGrid({ initialSearchText = "", lockedPack, lockedTag, navigationTitle }: MemeFilterTarget) {
  const { push } = useNavigation();
  const { gridColumns, showTitles = false } = getPreferenceValues<ExtensionPreferences>();
  const columns = resolveGridColumns(gridColumns);

  const [searchText, setSearchText] = useState(initialSearchText);
  const [dropdownValue, setDropdownValue] = useState("all");
  const abortable = useRef<AbortController | null>(null);

  const { data: packsData } = useCachedPromise(
    async () => {
      const response = await fetchPacks({ limit: 50 });
      return response.items;
    },
    [],
    { keepPreviousData: true },
  );

  const { data: tagsData } = useCachedPromise(
    async () => {
      const response = await fetchTags({ limit: 30 });
      return response.items;
    },
    [],
    { keepPreviousData: true },
  );

  const parsedFilter = useMemo(() => parseDropdownValue(dropdownValue), [dropdownValue]);
  const effectivePackId = lockedPack?.id ?? parsedFilter.packId;
  const effectiveTag = lockedTag ?? parsedFilter.tag;

  const {
    isLoading,
    data: memes,
    error,
    pagination,
    revalidate,
  } = usePromise(
    (query: string, contentType: ContentType | "", packId: string, tag: string) =>
      async (options: { page: number; cursor?: string }) => {
        const signal = abortable.current?.signal;
        const response = await fetchMemes(
          {
            query,
            limit: PAGE_SIZE,
            cursor: options.cursor ?? null,
            contentType,
            packId,
            tag,
          },
          signal,
        );
        const hydrated = await hydrateMemesWithMedia(response.items, signal);
        return {
          data: hydrated,
          hasMore: Boolean(response.next_cursor),
          cursor: response.next_cursor ?? undefined,
        };
      },
    [searchText, parsedFilter.contentType, effectivePackId, effectiveTag],
    { abortable },
  );

  const handleFilterPush = (target: MemeFilterTarget) => {
    push(<MemeGrid {...target} />);
  };

  const searchPlaceholder = lockedPack
    ? `Search in ${lockedPack.name} (@user, #tag, #sfw)...`
    : lockedTag
      ? `Search in #${lockedTag} (@user, #sfw)...`
      : "Search memes, @user, #tag, #sfw...";

  return (
    <Grid
      columns={columns}
      fit={Grid.Fit.Contain}
      inset={Grid.Inset.Zero}
      aspectRatio="1"
      filtering={false}
      throttle={true}
      isLoading={isLoading}
      navigationTitle={navigationTitle}
      searchText={searchText}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder={searchPlaceholder}
      pagination={pagination}
      searchBarAccessory={
        <Grid.Dropdown tooltip="Filter Memes" value={dropdownValue} onChange={setDropdownValue}>
          <Grid.Dropdown.Item title="All Memes" value="all" icon={Icon.AppWindowGrid3x3} />
          <Grid.Dropdown.Section title="Content Type">
            <Grid.Dropdown.Item title="Images & GIFs" value="type:image" icon={Icon.Image} />
            <Grid.Dropdown.Item title="Audio" value="type:audio" icon={Icon.SpeakerOn} />
            <Grid.Dropdown.Item title="Text" value="type:text" icon={Icon.Text} />
          </Grid.Dropdown.Section>
          {!lockedPack && packsData && packsData.length > 0 ? (
            <Grid.Dropdown.Section title="Packs">
              {packsData.map((pack) => (
                <Grid.Dropdown.Item
                  key={pack.id}
                  title={`${pack.name} (${pack.meme_count})`}
                  value={`pack:${pack.id}`}
                  icon={Icon.Folder}
                />
              ))}
            </Grid.Dropdown.Section>
          ) : null}
          {!lockedTag && tagsData && tagsData.length > 0 ? (
            <Grid.Dropdown.Section title="Popular Tags">
              {tagsData.map((tag) => (
                <Grid.Dropdown.Item
                  key={tag.id}
                  title={`#${tag.name} (${tag.meme_count})`}
                  value={`tag:${tag.name}`}
                  icon={Icon.Tag}
                />
              ))}
            </Grid.Dropdown.Section>
          ) : null}
        </Grid.Dropdown>
      }
    >
      {error ? (
        <Grid.EmptyView
          icon={Icon.ExclamationMark}
          title="Could Not Load Memes"
          description={error.message}
          actions={
            <ActionPanel>
              <Action title="Retry" icon={Icon.ArrowClockwise} onAction={revalidate} />
            </ActionPanel>
          }
        />
      ) : !isLoading && (!memes || memes.length === 0) ? (
        <Grid.EmptyView
          icon={Icon.MagnifyingGlass}
          title="No Memes Found"
          description="Try another keyword, @user, #tag, or clear the filter."
        />
      ) : (
        memes?.map((meme) => (
          <Grid.Item
            key={meme.id}
            content={buildGridItemContent(meme)}
            title={showTitles ? meme.title : undefined}
            actions={
              <MemeActions
                meme={meme}
                detailTarget={<MemeDetail meme={meme} onFilter={handleFilterPush} />}
                onFilter={handleFilterPush}
                onRetry={revalidate}
              />
            }
          />
        ))
      )}
    </Grid>
  );
}
