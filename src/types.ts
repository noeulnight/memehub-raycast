export type ContentType = "image" | "audio" | "text";

export type SafetyRating = "sfw" | "nsfw" | "unknown" | (string & {});

export interface Meme {
  id: string;
  pack_id: string | null;
  pack_name: string | null;
  safety_rating: SafetyRating;
  mime_type: string | null;
  created_by: string;
  created_by_name: string;
  created_by_username: string;
  content_type: ContentType;
  title: string;
  body_text: string | null;
  description: string;
  extracted_text: string;
  source_url: string | null;
  source_name: string | null;
  source_author: string | null;
  source_note: string | null;
  status: string;
  analysis_status: string;
  width: number | null;
  height: number | null;
  content_revision: number;
  created_at: string;
  updated_at: string;
  tags: string[];
}

export interface MediaAsset {
  url: string;
  expires_at?: string;
}

export interface MemeMedia {
  original: MediaAsset;
  thumbnail: MediaAsset;
}

export interface MemeWithMedia extends Meme {
  media?: MemeMedia;
}

export interface MemesResponse {
  items: Meme[];
  next_cursor: string | null;
}

export interface TagItem {
  id: string;
  name: string;
  meme_count: number;
}

export interface TagsResponse {
  items: TagItem[];
  next_cursor: string | null;
}

export interface PackItem {
  id: string;
  name: string;
  source_url: string | null;
  created_by: string;
  meme_count: number;
}

export interface PacksResponse {
  items: PackItem[];
  next_cursor: string | null;
}

export interface ParsedSearchQuery {
  uploader: string;
  tags: string[];
  text: string;
  safetyRating?: "sfw" | "nsfw";
}

export interface ExtensionPreferences {
  primaryAction?: "copy" | "paste";
  gridColumns?: string;
  showTitles?: boolean;
  baseUrl?: string;
}
