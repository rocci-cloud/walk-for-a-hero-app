import { useState } from "react";
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Header } from "../components/ui";
import { Pill } from "../components/Pill";
import { tap } from "../components/motion";
import { colors, fonts, radius, type } from "../theme";
import { MAX_PHOTOS, POST_MAX, community, pickPostPhotos, uploadPostPhoto } from "../lib/community";
import { MemberAvatar, RoleBadge } from "../community/parts";
import { useCommunity } from "../community/useCommunity";

type Shot = { key: string; local: string; url: string; uploading: boolean };

/** New post (2026-12-01). Only reachable for members whose server role can post. */
export default function Compose() {
  const { member, canPost } = useCommunity();
  const [text, setText] = useState("");
  const [shots, setShots] = useState<Shot[]>([]);
  const [announce, setAnnounce] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!member || !canPost) {
    return (
      <SafeAreaView style={st.safe}>
        <View style={st.pad}>
          <Header back title="New post" />
          <Text style={[type.body, { marginTop: 20 }]}>Posting is open to walkers, heroes, donors and the Foundation’s leadership. You can still comment and react on any post.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const uploading = shots.some((s) => s.uploading);
  const ready = shots.filter((s) => s.url).map((s) => s.url);
  const canSend = !busy && !uploading && (text.trim().length > 0 || ready.length > 0);

  const addPhotos = async () => {
    const assets = await pickPostPhotos(MAX_PHOTOS - shots.length);
    if (!assets.length) return;
    const added = assets.map((a, i) => ({ key: `${Date.now()}-${i}`, local: a.uri, url: "", uploading: true }));
    setShots((l) => [...l, ...added]);
    await Promise.all(assets.map(async (a, i) => {
      const key = added[i].key;
      try {
        const url = await uploadPostPhoto(a);
        setShots((l) => l.map((s) => (s.key === key ? { ...s, url, uploading: false } : s)));
      } catch (e: any) {
        setShots((l) => l.filter((s) => s.key !== key));
        Alert.alert("Photo not added", e.message);
      }
    }));
  };

  const submit = async () => {
    if (!canSend) return;
    setBusy(true);
    try {
      await community("create_post", { body: text.trim(), photos: ready, kind: announce ? "announcement" : "post" });
      tap.success();
      router.back();
    } catch (e: any) {
      Alert.alert("Not posted", e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={st.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={st.pad} keyboardShouldPersistTaps="handled">
          <Header back eyebrow="The Muster" title="New post" />
          <View style={st.who}>
            <MemberAvatar name={member.display_name} uri={member.avatar} role={member.role} />
            <View style={{ gap: 3 }}>
              <Text style={type.label}>{member.display_name}</Text>
              <RoleBadge role={member.role} label={member.label} />
            </View>
          </View>
          <TextInput
            value={text}
            onChangeText={(v) => setText(v.slice(0, POST_MAX))}
            placeholder={member.role === "walker" ? "How did today’s walk go?" : member.role === "hero" ? "Share an update with the people walking for you…" : "Share an update with the community…"}
            placeholderTextColor={colors.muted}
            multiline
            autoFocus
            style={st.input}
            accessibilityLabel="Post text"
          />
          {text.length > POST_MAX * 0.8 && <Text style={[type.bodySm, { textAlign: "right" }]}>{POST_MAX - text.length} left</Text>}

          {shots.length > 0 && (
            <View style={st.shots}>
              {shots.map((s) => (
                <View key={s.key} style={st.shot}>
                  <Image source={{ uri: s.local }} style={[StyleSheet.absoluteFill, s.uploading && { opacity: 0.4 }]} />
                  {s.uploading ? <ActivityIndicator color={colors.ink} /> : (
                    <Pressable onPress={() => setShots((l) => l.filter((x) => x.key !== s.key))} style={st.remove} accessibilityRole="button" accessibilityLabel="Remove photo" hitSlop={6}>
                      <Text style={{ color: colors.white, fontFamily: fonts.bold }}>✕</Text>
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
          )}

          <View style={st.tools}>
            <Pressable onPress={addPhotos} disabled={shots.length >= MAX_PHOTOS} style={[st.tool, shots.length >= MAX_PHOTOS && { opacity: 0.4 }]} accessibilityRole="button">
              <Text style={st.toolText}>📷 Photo {shots.length ? `(${shots.length}/${MAX_PHOTOS})` : ""}</Text>
            </Pressable>
            {member.can_announce && (
              <Pressable onPress={() => setAnnounce((v) => !v)} style={[st.tool, announce && { backgroundColor: "rgba(200,32,42,0.08)" }]} accessibilityRole="switch" accessibilityState={{ checked: announce }}>
                <Text style={st.toolText}>📣 Official update</Text>
              </Pressable>
            )}
          </View>
          <Text style={[type.bodySm, { fontSize: 12, marginTop: 12 }]}>Posts are public on the app and walkforahero.com. Location data is removed from photos.</Text>
          <Pill label={busy ? "Posting…" : "Post"} busy={busy} disabled={!canSend} onPress={submit} style={{ marginTop: 18 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  pad: { paddingHorizontal: 20, paddingBottom: 40 },
  who: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 18 },
  input: { marginTop: 14, minHeight: 150, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.hairline, padding: 16, textAlignVertical: "top", fontFamily: fonts.body, fontSize: 17, lineHeight: 24, color: colors.ink },
  shots: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  shot: { width: 76, height: 76, borderRadius: 10, overflow: "hidden", backgroundColor: colors.paperDeep, alignItems: "center", justifyContent: "center" },
  remove: { position: "absolute", top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: "rgba(17,26,58,0.75)", alignItems: "center", justifyContent: "center" },
  tools: { flexDirection: "row", gap: 8, marginTop: 12 },
  tool: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.white },
  toolText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
});
