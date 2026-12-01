import { useEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Header } from "../components/ui";
import { Pill } from "../components/Pill";
import { colors, fonts, radius, type } from "../theme";
import { CONNECTIONS, DEFAULT_CONSENT, community, type Member } from "../lib/community";
import { SITE_URL } from "../lib/config";
import { joined, refreshMe, useCommunity } from "../community/useCommunity";

/**
 * Join the Muster (2026-12-01) — the one-time step before commenting,
 * reacting or posting. This is where the newsletter list is captured: the
 * box is on by default, worded plainly, and the server stores the exact
 * wording and the time. The guidelines (and 18+) must be accepted.
 * Also shown to a member whose access is paused, with the reason.
 */
export default function MusterJoin() {
  const { me, member } = useCommunity();
  // null until the person edits it; until then the account name is shown.
  const [nameEdit, setName] = useState<string | null>(null);
  const name = nameEdit ?? (me?.name || "").slice(0, 40);
  const [connection, setConnection] = useState("");
  const [zip, setZip] = useState("");
  const [newsletter, setNewsletter] = useState(true);
  const [donorBadge, setDonorBadge] = useState(true);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!me) refreshMe();
  }, [me]);

  if (member?.status_message) {
    return (
      <SafeAreaView style={st.safe}>
        <View style={st.pad}>
          <Header back title="Access paused" />
          <Text style={[type.body, { marginTop: 18 }]}>{member.status_message}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const preview = me?.preview;
  const submit = async () => {
    if (!agree) {
      Alert.alert("One more thing", "Please agree to the community guidelines to join.");
      return;
    }
    setBusy(true);
    try {
      const out = await community<{ member: Member }>("join", {
        display_name: name.trim(), connection, zip, newsletter_opt_in: newsletter, accept_guidelines: true,
        show_donor_badge: preview?.role === "donor" ? donorBadge : false,
      });
      router.back();
      joined(out.member);
    } catch (e: any) {
      Alert.alert("Couldn’t join", e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={st.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={st.pad} keyboardShouldPersistTaps="handled">
          <Header back eyebrow="The Muster" title="One step to join" />
          <Text style={[type.body, { marginTop: 10 }]}>
            {preview?.can_post
              ? `You’ll post as ${preview.label}. You can share updates and photos, comment and react.`
              : "You can comment on and react to every post. Posting is open to walkers, heroes, donors and the Foundation’s leadership."}
          </Text>

          <Text style={st.label}>Your name, as shown on the timeline</Text>
          <TextInput value={name} onChangeText={setName} maxLength={40} autoComplete="name" style={st.input} accessibilityLabel="Your name" />

          <Text style={st.label}>How are you connected? (optional)</Text>
          <View style={st.chips}>
            {CONNECTIONS.map((c) => (
              <Pressable key={c.key} onPress={() => setConnection(connection === c.key ? "" : c.key)} accessibilityRole="button" accessibilityState={{ selected: connection === c.key }}
                style={[st.chip, connection === c.key && st.chipOn]}>
                <Text style={[st.chipText, connection === c.key && { color: colors.white }]}>{c.label}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={st.label}>ZIP code (optional, for walks and events near you)</Text>
          <TextInput value={zip} onChangeText={(v) => setZip(v.replace(/\D/g, "").slice(0, 5))} keyboardType="number-pad" style={[st.input, { width: 120 }]} accessibilityLabel="ZIP code" />

          {preview?.role === "donor" && (
            <View style={st.toggle}>
              <Text style={[type.body, { flex: 1, color: colors.ink }]}>Show a Donor badge next to my name. Amounts are never shown.</Text>
              <Switch value={donorBadge} onValueChange={setDonorBadge} trackColor={{ true: colors.red }} />
            </View>
          )}
          <View style={st.toggle}>
            <Text style={[type.body, { flex: 1, color: colors.ink }]}>{me?.consent_text || DEFAULT_CONSENT}</Text>
            <Switch value={newsletter} onValueChange={setNewsletter} trackColor={{ true: colors.red }} accessibilityLabel="Email updates" />
          </View>
          <View style={st.toggle}>
            <Text style={[type.body, { flex: 1, color: colors.ink }]}>
              I’m 18 or older and I agree to the{" "}
              <Text style={{ color: colors.blue, textDecorationLine: "underline" }} onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/community-guidelines`)}>community guidelines</Text>
              . No abuse, hate, harassment or spam.
            </Text>
            <Switch value={agree} onValueChange={setAgree} trackColor={{ true: colors.red }} accessibilityLabel="Agree to the community guidelines" />
          </View>

          <Pill label="Join the Muster" busy={busy} disabled={name.trim().length < 2} onPress={submit} style={{ marginTop: 22 }} />
          <Text style={[type.bodySm, { fontSize: 12, marginTop: 10, textAlign: "center" }]}>Your email and ZIP are never shown.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  pad: { paddingHorizontal: 20, paddingBottom: 40 },
  label: { ...type.labelSm, color: colors.muted, marginTop: 20, marginBottom: 8 },
  input: { borderRadius: 14, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 12, fontFamily: fonts.body, fontSize: 16, color: colors.ink },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.white },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  toggle: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 18 },
});
