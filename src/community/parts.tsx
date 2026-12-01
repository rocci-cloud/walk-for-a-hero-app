import { useState } from "react";
import { Alert, Image, Linking, Modal, Pressable, StyleSheet, Text, View, type TextStyle } from "react-native";
import { colors, fonts, radius, type } from "../theme";
import { tap } from "../components/motion";
import {
  REACTIONS, REACTION_BY_KEY, REPORT_REASONS, community, isFoundation, linkify, topReactions, totalReactions,
  type Author,
} from "../lib/community";
import { setMember, useCommunity } from "./useCommunity";

/*
 * Shared pieces of the Muster (2026-12-01). Badge colours follow the app's
 * colour roles: brass = Foundation leadership, red = heroes (the mission),
 * blue = walkers, ink outline = donors and members. Green stays money only.
 */
const BADGE: Record<string, { bg: string; fg: string; border: string }> = {
  founder: { bg: "rgba(201,160,76,0.16)", fg: colors.brassText, border: colors.brass },
  board: { bg: "rgba(201,160,76,0.16)", fg: colors.brassText, border: colors.brass },
  advisor: { bg: "rgba(201,160,76,0.10)", fg: colors.brassText, border: colors.brass },
  team: { bg: "rgba(201,160,76,0.10)", fg: colors.brassText, border: colors.brass },
  hero: { bg: colors.red, fg: colors.white, border: colors.red },
  walker: { bg: "rgba(27,44,143,0.08)", fg: colors.blue, border: colors.blue },
  donor: { bg: "transparent", fg: colors.ink, border: "rgba(17,26,58,0.35)" },
  supporter: { bg: "transparent", fg: colors.muted, border: colors.hairline },
};

export function RoleBadge({ role, label }: { role: string; label: string }) {
  const b = BADGE[role] || BADGE.supporter;
  return (
    <View style={[s.badge, { backgroundColor: b.bg, borderColor: b.border }]}>
      <Text style={[s.badgeText, { color: b.fg }]} numberOfLines={1}>{label.toUpperCase()}</Text>
    </View>
  );
}

export function MemberAvatar({ name, uri, role, size = 42 }: { name: string; uri?: string; role?: string; size?: number }) {
  const initials = String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  const ring = role === "hero" ? colors.red : isFoundation(role || "") ? colors.brass : "transparent";
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: ring === "transparent" ? 0 : 2, borderColor: ring, overflow: "hidden", backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} accessibilityIgnoresInvertColors />
      ) : (
        <Text style={{ fontFamily: fonts.heavy, color: colors.white, fontSize: size * 0.36 }}>{initials}</Text>
      )}
    </View>
  );
}

/** Text with tappable links. Never rendered as HTML. */
export function RichText({ text, style }: { text: string; style: TextStyle }) {
  return (
    <Text style={style} selectable>
      {linkify(text).map((p, i) =>
        "href" in p ? (
          <Text key={i} style={{ color: colors.blue, textDecorationLine: "underline" }} onPress={() => Linking.openURL(p.href)}>
            {p.label}
          </Text>
        ) : (
          <Text key={i}>{p.text}</Text>
        ),
      )}
    </Text>
  );
}

export function AuthorLine({ a, date, small }: { a: Author; date: string; small?: boolean }) {
  return (
    <View style={s.authorLine}>
      <Text style={[small ? type.labelSm : type.label, { flexShrink: 1 }]} numberOfLines={1}>{a.name}</Text>
      <RoleBadge role={a.role} label={a.label} />
      <Text style={s.time}>{date}</Text>
    </View>
  );
}

export function ReactionSummary({ counts }: { counts: Record<string, number> }) {
  const n = totalReactions(counts);
  if (!n) return null;
  return <Text style={s.summary} accessibilityLabel={`${n} reactions`}>{topReactions(counts)} {n}</Text>;
}

/** "React" button that opens a row of the five reactions. */
export function ReactControl({ mine, onReact, compact }: { mine: string; onReact: (key: string) => void; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const current = REACTION_BY_KEY[mine];
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={current ? `Your reaction: ${current.label}. Change` : "React"}
        onPress={() => { tap.light(); setOpen((v) => !v); }}
        style={({ pressed }) => [compact ? s.actionSm : s.action, current && s.actionOn, pressed && { opacity: 0.6 }]}
        hitSlop={4}
      >
        <Text style={compact ? s.actionTextSm : s.actionText}>{current ? `${current.emoji} ${current.label}` : "🫡 React"}</Text>
      </Pressable>
      {open && (
        <View style={s.picker} accessibilityRole="menu">
          {REACTIONS.map((r) => (
            <Pressable
              key={r.key}
              accessibilityRole="menuitem"
              accessibilityLabel={r.label}
              accessibilityState={{ selected: r.key === mine }}
              onPress={() => { tap.select(); setOpen(false); onReact(r.key === mine ? "" : r.key); }}
              style={({ pressed }) => [s.pickItem, r.key === mine && { backgroundColor: colors.paperDeep }, pressed && { transform: [{ scale: 1.15 }] }]}
            >
              <Text style={{ fontSize: 26 }}>{r.emoji}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/** Report reasons sheet. Apple 1.2 / Google UGC. */
export function ReportSheet({ target, onClose, onDone }: { target: { type: "post" | "comment"; id: string } | null; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const send = async (reason: string) => {
    if (!target) return;
    setBusy(true);
    try {
      await community("report", { target_type: target.type, target_id: target.id, reason });
      onClose();
      Alert.alert("Thank you", "The Foundation’s moderators will review it. It’s hidden from your timeline now.");
      onDone();
    } catch (e: any) {
      Alert.alert("Report not sent", e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal visible={!!target} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel="Close" />
      <View style={s.sheet}>
        <Text style={type.title}>Report this {target?.type === "comment" ? "comment" : "post"}</Text>
        <Text style={[type.bodySm, { marginTop: 4 }]}>Reports are private. The author won’t know who reported.</Text>
        <View style={{ marginTop: 14 }}>
          {REPORT_REASONS.map((r) => (
            <Pressable key={r.key} disabled={busy} onPress={() => send(r.key)} style={({ pressed }) => [s.reason, pressed && { backgroundColor: colors.paperDeep }]} accessibilityRole="button">
              <Text style={type.label}>{r.label}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable onPress={onClose} style={s.cancel} accessibilityRole="button"><Text style={[type.label, { color: colors.muted }]}>Cancel</Text></Pressable>
      </View>
    </Modal>
  );
}

/** The ••• menu: Copy-free on phones; Report / Block for others, Delete for mine. */
export function useItemMenu() {
  const { member, guard, isAdmin } = useCommunity();
  const [report, setReport] = useState<{ type: "post" | "comment"; id: string } | null>(null);
  const open = (item: { id: string; mine: boolean; author: Author; post_id?: string }, kind: "post" | "comment", onGone: () => void) => {
    tap.light();
    if (item.mine) {
      Alert.alert(`Delete this ${kind}?`, "This can’t be undone.", [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: async () => {
          try { await community("delete_own", { target_type: kind, target_id: item.id }); onGone(); } catch (e: any) { Alert.alert("Not deleted", e.message); }
        } },
      ]);
      return;
    }
    const buttons: any[] = [{ text: "Report", onPress: () => guard(() => setReport({ type: kind, id: item.id })) }];
    if (!isFoundation(item.author.role)) {
      buttons.push({ text: `Block ${item.author.name.split(" ")[0]}`, style: "destructive", onPress: () => guard(() => {
        Alert.alert(`Block ${item.author.name}?`, "You won’t see their posts or comments, and they can’t reply to your posts.", [
          { text: "Cancel", style: "cancel" },
          { text: "Block", style: "destructive", onPress: async () => {
            try {
              const out: any = await community("block", { member_id: item.author.id });
              if (member) setMember({ ...member, blocked_member_ids: out.blocked_member_ids });
            } catch (e: any) { Alert.alert("Not blocked", e.message); }
          } },
        ]);
      }) });
    }
    if (isAdmin) {
      // Android shows at most three buttons, so a moderator gets Remove in
      // place of Block (blocking is for members; moderators remove instead).
      buttons.splice(1, buttons.length - 1, { text: "Remove (moderator)", style: "destructive", onPress: async () => {
        try { await community("admin_moderate", { target_type: kind, target_id: item.id, decision: "remove" }); onGone(); } catch (e: any) { Alert.alert("Not removed", e.message); }
      } });
    }
    buttons.push({ text: "Cancel", style: "cancel" });
    Alert.alert(kind === "post" ? "Post options" : "Comment options", undefined, buttons);
  };
  return { open, report, setReport };
}

export const s = StyleSheet.create({
  badge: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1.5, maxWidth: 200 },
  badgeText: { fontFamily: fonts.bold, fontSize: 9.5, letterSpacing: 0.6 },
  authorLine: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 6, rowGap: 2 },
  time: { ...type.bodySm, fontSize: 12, color: colors.muted },
  summary: { ...type.bodySm, color: colors.muted },
  action: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 9, borderRadius: radius.pill },
  actionSm: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: radius.pill },
  actionOn: { backgroundColor: "rgba(200,32,42,0.08)" },
  actionText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  actionTextSm: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.secondary },
  picker: { flexDirection: "row", gap: 4, backgroundColor: colors.white, borderRadius: radius.pill, padding: 6, borderWidth: 1, borderColor: colors.hairline, marginTop: 6, alignSelf: "flex-start" },
  pickItem: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  scrim: { flex: 1, backgroundColor: "rgba(17,26,58,0.4)" },
  sheet: { backgroundColor: colors.paper, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, padding: 22, paddingBottom: 40 },
  reason: { paddingVertical: 15, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  cancel: { alignItems: "center", paddingVertical: 16, marginTop: 6 },
});
