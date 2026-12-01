import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Header } from "../../components/ui";
import { Pill } from "../../components/Pill";
import { tap } from "../../components/motion";
import { colors, fonts, radius, type } from "../../theme";
import { FEED_FILTERS, community, type Post } from "../../lib/community";
import { SITE_URL } from "../../lib/config";
import { PostCard } from "../../community/PostCard";
import { MemberAvatar, RoleBadge } from "../../community/parts";
import { useCommunity } from "../../community/useCommunity";

/**
 * The Muster — the community timeline (2026-12-01). Same posts as
 * walkforahero.com/timeline, same `community` function. Reading is open;
 * commenting and reacting need the one-time join (name, connection, ZIP,
 * newsletter, guidelines); posting is for walkers, heroes, donors and
 * Foundation leadership, checked by the server.
 */
export default function Muster() {
  const { member, canPost, guard, refresh } = useCommunity();
  const [filter, setFilter] = useState("all");
  const [posts, setPosts] = useState<Post[]>([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const loadingMore = useRef(false);

  const load = useCallback(async (p: number, f = filter) => {
    const out = await community<{ posts: Post[]; has_more: boolean }>("feed", { page: p, filter: f });
    return out;
  }, [filter]);

  const reload = useCallback(async () => {
    try {
      const out = await load(0);
      setError("");
      setPosts(out.posts);
      setMore(out.has_more);
      setPage(0);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [load]);

  useEffect(() => {
    let live = true;
    load(0)
      .then((out) => { if (!live) return; setError(""); setPosts(out.posts); setMore(out.has_more); setPage(0); })
      .catch((e) => { if (live) setError(e.message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [load, member?.id]);

  // A new post from the compose screen, or a change on a thread, shows on return.
  const firstFocus = useRef(true);
  useFocusEffect(useCallback(() => {
    if (firstFocus.current) { firstFocus.current = false; return; }
    reload();
  }, [reload]));

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([reload(), refresh()]);
    setRefreshing(false);
  };

  const loadMore = async () => {
    if (!more || loadingMore.current) return;
    loadingMore.current = true;
    try {
      const out = await load(page + 1);
      setPosts((list) => [...list, ...out.posts.filter((x) => !list.some((y) => y.id === x.id))]);
      setMore(out.has_more);
      setPage(page + 1);
    } catch {
      /* pull to refresh retries */
    } finally {
      loadingMore.current = false;
    }
  };

  const top = (
    <View>
      <Header eyebrow="Community timeline" title="The Muster" />
      <Text style={[type.bodySm, { marginTop: 4 }]}>Heroes, walkers and the Foundation, in their own words.</Text>

      {member ? (
        <View style={st.me}>
          <MemberAvatar name={member.display_name} uri={member.avatar} role={member.role} size={36} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={type.labelSm} numberOfLines={1}>{member.display_name}</Text>
            <RoleBadge role={member.role} label={member.label} />
          </View>
          {canPost ? (
            <Pressable onPress={() => { tap.medium(); router.push("/compose"); }} style={({ pressed }) => [st.post, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Text style={st.postText}>+ Post</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={st.join}>
          <Text style={type.label}>Cheer them on.</Text>
          <Text style={[type.bodySm, { marginTop: 2 }]}>Join once to comment and react. It takes a few seconds.</Text>
          <Pill label="Join the Muster" onPress={() => guard()} style={{ marginTop: 12 }} />
        </View>
      )}
      {member?.status_message ? <Text style={[type.bodySm, { color: colors.red, marginTop: 8 }]}>{member.status_message}</Text> : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 16, marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {FEED_FILTERS.map((f) => (
          <Pressable
            key={f.key}
            onPress={() => { tap.select(); if (f.key !== filter) { setLoading(true); setFilter(f.key); } }}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === f.key }}
            style={[st.chip, filter === f.key && st.chipOn]}
          >
            <Text style={[st.chipText, filter === f.key && { color: colors.white }]}>{f.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ height: 14 }} />
    </View>
  );

  return (
    <SafeAreaView style={st.safe} edges={["top"]}>
      <FlatList
        data={loading ? [] : posts}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => <PostCard post={item} onGone={() => setPosts((l) => l.filter((x) => x.id !== item.id))} onPost={(np) => setPosts((l) => l.map((x) => (x.id === np.id ? np : x)))} />}
        ListHeaderComponent={top}
        ListEmptyComponent={
          loading ? <ActivityIndicator color={colors.red} style={{ marginTop: 30 }} /> : error ? (
            <Text style={[type.body, { textAlign: "center", marginTop: 30 }]}>{error}</Text>
          ) : (
            <View style={st.empty}>
              <Text style={type.title}>No posts here yet.</Text>
              <Text style={[type.bodySm, { marginTop: 6, textAlign: "center" }]}>{canPost ? "Be the first. Share how your walk went." : "Walkers, heroes and the Foundation post here. Check back soon."}</Text>
            </View>
          )
        }
        ListFooterComponent={
          <View style={{ paddingVertical: 8, alignItems: "center" }}>
            {more ? <ActivityIndicator color={colors.muted} /> : null}
            <Text style={[type.bodySm, { fontSize: 12, color: colors.muted, textAlign: "center", marginTop: 8 }]} onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/community-guidelines`)}>
              Keep it respectful. <Text style={{ textDecorationLine: "underline" }}>Community guidelines</Text>. Use ••• on any post to report or block.
            </Text>
          </View>
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        contentContainerStyle={st.pad}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      />
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  pad: { paddingHorizontal: 20, paddingBottom: 130 },
  me: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16, backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline, padding: 12 },
  post: { backgroundColor: colors.red, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 10 },
  postText: { fontFamily: fonts.bold, fontSize: 14, color: colors.white },
  join: { marginTop: 16, backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline, padding: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.white },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  empty: { alignItems: "center", paddingVertical: 40, paddingHorizontal: 20 },
});
