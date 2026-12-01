import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { callFunction, functionError } from "./base44";
import { BASE44_APP_ID, BASE44_SERVER_URL } from "./config";
import { currentToken } from "./session";

/**
 * Community timeline ("The Muster") — the same `community` backend function
 * the website's /timeline uses (2026-12-01). Every rule (who can post, the
 * language filter, reports, blocks, rate limits) is enforced there; nothing
 * here is trusted by the server.
 */

export type Author = { id: string; name: string; avatar: string; role: string; label: string; link: string };
export type Comment = {
  id: string; post_id: string; parent_id: string; author: Author; body: string;
  reaction_counts: Record<string, number>; my_reaction: string; mine: boolean; created_date: string;
};
export type Post = {
  id: string; author: Author; body: string; photos: string[]; hero_id: string; hero_name: string;
  kind: "post" | "announcement"; pinned: boolean; comment_count: number;
  reaction_counts: Record<string, number>; my_reaction: string; mine: boolean; created_date: string;
  comments: Comment[];
};
export type Member = {
  id: string; display_name: string; avatar: string; role: string; label: string; link: string;
  can_post: boolean; can_announce: boolean; status: string; status_message: string | null;
  connection: string; zip: string; newsletter_opt_in: boolean; show_donor_badge: boolean; is_donor: boolean;
  blocked_member_ids: string[];
};
export type Me = {
  signed_in: boolean; is_admin?: boolean; name?: string; email?: string; member: Member | null;
  preview?: { role: string; label: string; can_post: boolean } | null; consent_text?: string;
};

export const REACTIONS = [
  { key: "salute", emoji: "🫡", label: "Salute" },
  { key: "keep_going", emoji: "💪", label: "Keep going" },
  { key: "proud", emoji: "🇺🇸", label: "So proud" },
  { key: "love", emoji: "❤️", label: "Love this" },
  { key: "praying", emoji: "🙏", label: "Praying" },
] as const;
export const REACTION_BY_KEY: Record<string, (typeof REACTIONS)[number]> = Object.fromEntries(REACTIONS.map((r) => [r.key, r]));

export const REPORT_REASONS = [
  { key: "abusive", label: "Abusive or hateful" },
  { key: "spam", label: "Spam or a scam" },
  { key: "false_info", label: "False information" },
  { key: "inappropriate", label: "Inappropriate photo or content" },
  { key: "other", label: "Something else" },
];
export const CONNECTIONS = [
  { key: "veteran", label: "I'm a veteran" },
  { key: "military_family", label: "Military family" },
  { key: "first_responder", label: "First responder" },
  { key: "supporter", label: "Supporter" },
];
export const FEED_FILTERS = [
  { key: "all", label: "All" },
  { key: "heroes", label: "Heroes" },
  { key: "walkers", label: "Walkers" },
  { key: "foundation", label: "Foundation" },
  { key: "donors", label: "Donors" },
];
export const POST_MAX = 2000;
export const COMMENT_MAX = 1000;
export const MAX_PHOTOS = 4;
export const DEFAULT_CONSENT = "Send me Walk For A Hero updates by email. Unsubscribe anytime.";

export class CommunityError extends Error {
  code: string;
  constructor(message: string, code = "") {
    super(message);
    this.code = code;
  }
}

export async function community<T = any>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  try {
    const out: any = await callFunction("community", { action, ...params });
    if (out?.error) throw new CommunityError(out.error, out.code);
    return out as T;
  } catch (e: any) {
    if (e instanceof CommunityError) throw e;
    const body = e?.response?.data ?? e?.data ?? null;
    throw new CommunityError(functionError(e) || "We couldn't reach the timeline. Check your connection and try again.", body?.code || "");
  }
}

/* ---- photos: longest side 1600 px, JPEG, metadata (incl. GPS) stripped -- */
export async function pickPostPhotos(max: number): Promise<{ uri: string; width: number; height: number }[]> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: max > 1,
    selectionLimit: max,
    quality: 1,
  });
  if (res.canceled) return [];
  return (res.assets || []).slice(0, max).map((a) => ({ uri: a.uri, width: a.width, height: a.height }));
}

export async function uploadPostPhoto(asset: { uri: string; width: number; height: number }): Promise<string> {
  const longest = Math.max(asset.width || 0, asset.height || 0);
  let ctx = ImageManipulator.manipulate(asset.uri);
  if (longest > 1600) {
    ctx = asset.width >= asset.height ? ctx.resize({ width: 1600 }) : ctx.resize({ height: 1600 });
  }
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  try {
    const token = await currentToken();
    const form = new FormData();
    form.append("file", { uri: out.uri, name: "timeline-photo.jpg", type: "image/jpeg" } as any);
    const res = await fetch(`${BASE44_SERVER_URL}/api/apps/${BASE44_APP_ID}/integration-endpoints/Core/UploadFile`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok || !body?.file_url) throw new CommunityError("The photo didn't upload. Please try again.");
    return body.file_url;
  } finally {
    for (const uri of [asset.uri, out.uri]) {
      try {
        const f = new File(uri);
        if (f.exists) f.delete();
      } catch {
        /* the OS clears the cache eventually */
      }
    }
  }
}

/* ---- display ------------------------------------------------------------ */
export function timeAgo(iso: string): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
export function totalReactions(counts: Record<string, number>) {
  return Object.values(counts || {}).reduce((a, b) => a + (Number(b) || 0), 0);
}
export function topReactions(counts: Record<string, number>) {
  return Object.entries(counts || {})
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => REACTION_BY_KEY[k]?.emoji || "")
    .join("");
}
export const isFoundation = (role: string) => ["founder", "board", "advisor", "team"].includes(role);

/** Split text into plain runs and links (rendered as Text, never HTML). */
export function linkify(text: string): ({ text: string } | { href: string; label: string })[] {
  const re = /\b((?:https?:\/\/|www\.)[^\s<]+[^\s<.,;:!?)"'\]])/gi;
  const out: ({ text: string } | { href: string; label: string })[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    const href = m[0].startsWith("http") ? m[0] : `https://${m[0]}`;
    out.push({ href, label: m[0].length > 40 ? `${m[0].slice(0, 37)}…` : m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
