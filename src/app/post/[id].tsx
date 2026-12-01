import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { Header } from "../../components/ui";
import { tap } from "../../components/motion";
import { colors, fonts, radius, type } from "../../theme";
import { COMMENT_MAX, community, type Comment, type Post } from "../../lib/community";
import { CommentRow, PostCard } from "../../community/PostCard";
import { MemberAvatar } from "../../community/parts";
import { useCommunity } from "../../community/useCommunity";

/** One post with every comment and the reply box (2026-12-01). */
export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { member, guard, blocked } = useCommunity();
  const [post, setPost] = useState<Post | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    community<{ post: Post }>("post", { post_id: id })
      .then((out) => { if (live) setPost(out.post); })
      .catch((e) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [id, member?.id]);

  const send = () => guard(async () => {
    if (!text.trim() || !post) return;
    setBusy(true);
    try {
      const out: any = await community("create_comment", { post_id: post.id, parent_id: replyTo?.id || "", body: text.trim() });
      tap.success();
      setPost({ ...post, comments: [...post.comments, out.comment], comment_count: out.comment_count });
      setText("");
      setReplyTo(null);
    } catch (e: any) {
      Alert.alert("Not sent", e.message);
    } finally {
      setBusy(false);
    }
  });

  const comments = (post?.comments || []).filter((c) => !blocked.has(c.author.id));
  const tops = comments.filter((c) => !c.parent_id);
  const setComment = (nc: Comment) => post && setPost({ ...post, comments: post.comments.map((c) => (c.id === nc.id ? nc : c)) });
  const dropComment = (cid: string) => post && setPost({ ...post, comments: post.comments.filter((c) => c.id !== cid && c.parent_id !== cid), comment_count: Math.max(0, post.comment_count - 1) });

  return (
    <SafeAreaView style={st.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={st.pad} keyboardShouldPersistTaps="handled">
          <Header back eyebrow="The Muster" title="Post" />
          <View style={{ height: 14 }} />
          {error ? <Text style={[type.body, { marginTop: 20 }]}>{error}</Text> : !post ? <ActivityIndicator color={colors.red} style={{ marginTop: 30 }} /> : (
            <>
              <PostCard key={post.id + post.comment_count} post={post} detail onPost={(p) => setPost({ ...p, comments: post.comments })} />
              <Text style={[type.kicker, { marginBottom: 2 }]}>{post.comment_count} {post.comment_count === 1 ? "COMMENT" : "COMMENTS"}</Text>
              {tops.map((c) => (
                <View key={c.id}>
                  <CommentRow c={c} onChange={setComment} onGone={() => dropComment(c.id)} onReply={() => setReplyTo(c)} />
                  {comments.filter((r) => r.parent_id === c.id).map((r) => (
                    <CommentRow key={r.id} reply c={r} onChange={setComment} onGone={() => dropComment(r.id)} />
                  ))}
                </View>
              ))}
            </>
          )}
        </ScrollView>
        {post && (
          <View style={st.bar}>
            {replyTo && (
              <Text style={[type.bodySm, { marginBottom: 6 }]}>
                Replying to {replyTo.author.name} · <Text style={{ color: colors.blue }} onPress={() => setReplyTo(null)}>cancel</Text>
              </Text>
            )}
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
              <MemberAvatar name={member?.display_name || "?"} uri={member?.avatar} role={member?.role} size={34} />
              <TextInput
                value={text}
                onChangeText={(v) => setText(v.slice(0, COMMENT_MAX))}
                onFocus={() => { if (!member) guard(); }}
                placeholder={member ? (replyTo ? "Write a reply…" : "Write a comment…") : "Join to comment…"}
                placeholderTextColor={colors.muted}
                multiline
                style={st.input}
                accessibilityLabel="Comment"
              />
              <Pressable onPress={send} disabled={busy || !text.trim()} style={[st.send, (busy || !text.trim()) && { opacity: 0.4 }]} accessibilityRole="button" accessibilityLabel="Send comment">
                {busy ? <ActivityIndicator color={colors.white} /> : <Text style={st.sendText}>Send</Text>}
              </Pressable>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  pad: { paddingHorizontal: 20, paddingBottom: 30 },
  bar: { borderTopWidth: 1, borderTopColor: colors.hairline, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 10 },
  input: { flex: 1, minHeight: 40, maxHeight: 120, borderRadius: 20, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.paper, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  send: { backgroundColor: colors.red, borderRadius: radius.pill, paddingHorizontal: 16, height: 40, justifyContent: "center" },
  sendText: { fontFamily: fonts.bold, fontSize: 14, color: colors.white },
});
