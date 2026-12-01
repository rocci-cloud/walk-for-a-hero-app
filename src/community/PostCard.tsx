import { useState } from "react";
import { Alert, Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { colors, fonts, radius, shadow, type } from "../theme";
import { community, timeAgo, type Comment, type Post } from "../lib/community";
import { useCommunity } from "./useCommunity";
import { AuthorLine, MemberAvatar, ReactControl, ReactionSummary, ReportSheet, RichText, s as p, useItemMenu } from "./parts";

/*
 * One post (2026-12-01). In the feed it shows the two latest comments and
 * opens the full thread on /post/[id]; `detail` renders everything there.
 */

export function CommentRow({ c, onChange, onGone, onReply, reply }: { c: Comment; onChange: (c: Comment) => void; onGone: () => void; onReply?: () => void; reply?: boolean }) {
  const { guard } = useCommunity();
  const menu = useItemMenu();
  const react = (key: string) => guard(async () => {
    try {
      const out: any = await community("react", { target_type: "comment", target_id: c.id, reaction: key });
      onChange({ ...c, reaction_counts: out.reaction_counts, my_reaction: out.my_reaction });
    } catch (e: any) { Alert.alert("", e.message); }
  });
  return (
    <View style={[st.comment, reply && { marginLeft: 44, marginTop: 8 }]}>
      <MemberAvatar name={c.author.name} uri={c.author.avatar} role={c.author.role} size={reply ? 28 : 34} />
      <View style={{ flex: 1 }}>
        <Pressable onLongPress={() => menu.open(c, "comment", onGone)} delayLongPress={350} style={st.bubble} accessibilityHint="Long press for options">
          <AuthorLine a={c.author} date={timeAgo(c.created_date)} small />
          <RichText text={c.body} style={{ ...type.body, color: colors.ink, fontSize: 15, lineHeight: 21, marginTop: 2 }} />
        </Pressable>
        <View style={st.commentActions}>
          <ReactControl compact mine={c.my_reaction} onReact={react} />
          {onReply && (
            <Pressable onPress={() => guard(onReply)} style={p.actionSm} accessibilityRole="button"><Text style={p.actionTextSm}>Reply</Text></Pressable>
          )}
          <Pressable onPress={() => menu.open(c, "comment", onGone)} style={p.actionSm} accessibilityRole="button" accessibilityLabel="Comment options"><Text style={p.actionTextSm}>•••</Text></Pressable>
          <ReactionSummary counts={c.reaction_counts} />
        </View>
      </View>
      <ReportSheet target={menu.report} onClose={() => menu.setReport(null)} onDone={onGone} />
    </View>
  );
}

export function PostCard({ post: initial, onGone, detail = false, onPost }: { post: Post; onGone?: () => void; detail?: boolean; onPost?: (p: Post) => void }) {
  const { guard, blocked } = useCommunity();
  const menu = useItemMenu();
  const [post, setPost] = useState(initial);
  const [photo, setPhoto] = useState(-1);
  const [gone, setGone] = useState(false);
  if (gone || blocked.has(post.author.id)) return null;

  const update = (next: Post) => { setPost(next); onPost?.(next); };
  const remove = () => { setGone(true); onGone?.(); };
  const react = (key: string) => guard(async () => {
    try {
      const out: any = await community("react", { target_type: "post", target_id: post.id, reaction: key });
      update({ ...post, reaction_counts: out.reaction_counts, my_reaction: out.my_reaction });
    } catch (e: any) { Alert.alert("", e.message); }
  });
  const open = () => router.push({ pathname: "/post/[id]", params: { id: post.id } });
  const comments = post.comments.filter((c) => !blocked.has(c.author.id) && !c.parent_id);

  return (
    <View style={[st.card, shadow.card, post.kind === "announcement" && { borderColor: colors.brass }]}>
      {(post.pinned || post.kind === "announcement") && (
        <Text style={st.kicker}>
          {[post.pinned && "PINNED", post.kind === "announcement" && "OFFICIAL UPDATE FROM THE FOUNDATION"].filter(Boolean).join(" · ")}
        </Text>
      )}
      <View style={st.head}>
        <MemberAvatar name={post.author.name} uri={post.author.avatar} role={post.author.role} />
        <View style={{ flex: 1 }}>
          <AuthorLine a={post.author} date={timeAgo(post.created_date)} />
          {post.hero_name ? <Text style={st.for}>for {post.hero_name}</Text> : null}
        </View>
        <Pressable onPress={() => menu.open(post, "post", remove)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Post options" style={st.more}>
          <Text style={st.moreText}>•••</Text>
        </Pressable>
      </View>

      {post.body ? (
        <Pressable onPress={detail ? undefined : open} disabled={detail}>
          <RichText text={post.body} style={{ ...type.body, color: colors.ink, marginTop: 10 }} />
        </Pressable>
      ) : null}

      {post.photos.length > 0 && (
        <View style={[st.photos, post.photos.length > 1 && { flexDirection: "row", flexWrap: "wrap" }]}>
          {post.photos.map((uri, i) => (
            <Pressable key={uri} onPress={() => setPhoto(i)} accessibilityRole="imagebutton" accessibilityLabel={`Photo ${i + 1} of ${post.photos.length}`}
              style={post.photos.length === 1 ? { width: "100%", aspectRatio: 4 / 3 } : { width: "49.5%", aspectRatio: 1 }}>
              <Image source={{ uri }} style={{ flex: 1, borderRadius: 10, backgroundColor: colors.paperDeep }} resizeMode="cover" />
            </Pressable>
          ))}
        </View>
      )}

      <View style={st.counts}>
        <ReactionSummary counts={post.reaction_counts} />
        {post.comment_count > 0 && !detail ? (
          <Pressable onPress={open} hitSlop={6}><Text style={p.summary}>{post.comment_count} {post.comment_count === 1 ? "comment" : "comments"}</Text></Pressable>
        ) : <View />}
      </View>

      <View style={st.actions}>
        <ReactControl mine={post.my_reaction} onReact={react} />
        {!detail && (
          <Pressable onPress={open} style={({ pressed }) => [p.action, pressed && { opacity: 0.6 }]} accessibilityRole="button">
            <Text style={p.actionText}>💬 Comment</Text>
          </Pressable>
        )}
      </View>

      {!detail && comments.length > 0 && (
        <View style={{ marginTop: 6 }}>
          {comments.slice(-2).map((c) => (
            <CommentRow
              key={c.id}
              c={c}
              onChange={(nc) => update({ ...post, comments: post.comments.map((x) => (x.id === nc.id ? nc : x)) })}
              onGone={() => update({ ...post, comments: post.comments.filter((x) => x.id !== c.id), comment_count: Math.max(0, post.comment_count - 1) })}
            />
          ))}
          {post.comment_count > comments.length && (
            <Pressable onPress={open} style={{ paddingVertical: 8 }}><Text style={[type.labelSm, { color: colors.blue }]}>View all {post.comment_count} comments</Text></Pressable>
          )}
        </View>
      )}

      <ReportSheet target={menu.report} onClose={() => menu.setReport(null)} onDone={remove} />
      <Modal visible={photo >= 0} transparent animationType="fade" onRequestClose={() => setPhoto(-1)}>
        <Pressable style={st.viewer} onPress={() => setPhoto(-1)} accessibilityLabel="Close photo">
          {photo >= 0 && <Image source={{ uri: post.photos[photo] }} style={{ width: "100%", height: "80%" }} resizeMode="contain" />}
          {post.photos.length > 1 && (
            <Pressable onPress={() => setPhoto((i) => (i + 1) % post.photos.length)} style={st.next}><Text style={[type.label, { color: colors.white }]}>Next ({photo + 1}/{post.photos.length})</Text></Pressable>
          )}
        </Pressable>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline, padding: 16, marginBottom: 14 },
  kicker: { ...type.kicker, color: colors.brassText, marginBottom: 10 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  for: { ...type.bodySm, fontSize: 12.5, color: colors.muted, marginTop: 2 },
  more: { paddingHorizontal: 6, paddingVertical: 2 },
  moreText: { fontFamily: fonts.bold, fontSize: 16, color: colors.muted, letterSpacing: 1 },
  photos: { marginTop: 12, gap: 4, justifyContent: "space-between" },
  counts: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10, minHeight: 18 },
  actions: { flexDirection: "row", alignItems: "flex-start", gap: 4, borderTopWidth: 1, borderTopColor: colors.hairline, marginTop: 8, paddingTop: 6 },
  comment: { flexDirection: "row", gap: 8, marginTop: 10 },
  bubble: { backgroundColor: colors.paper, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  commentActions: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 2, flexWrap: "wrap" },
  viewer: { flex: 1, backgroundColor: "rgba(0,0,0,0.94)", alignItems: "center", justifyContent: "center" },
  next: { position: "absolute", bottom: 60, backgroundColor: "rgba(17,26,58,0.8)", paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999 },
});
