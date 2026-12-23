import { useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { Alert } from "react-native";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { supabase } from "../../lib/supabase";
import { callApi } from "../../lib/api";
import { C } from "../../lib/theme";

type Msg = { id: string; sender_id: string; body: string; created_at: string };

export default function Thread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const nav = useNavigation();
  const router = useRouter();
  const [other, setOther] = useState("");
  const [otherName, setOtherName] = useState("");
  const [iAmCustomer, setIAmCustomer] = useState(false);
  const [uid, setUid] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const list = useRef<FlatList<Msg>>(null);
  const add = (m: Msg) => setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const me = s.session?.user.id ?? "";
      setUid(me);
      const { data: conv } = await supabase.from("conversations").select("customer_id, provider_id").eq("id", id).maybeSingle();
      if (conv) {
        const o = conv.customer_id === me ? conv.provider_id : conv.customer_id;
        const { data: pr } = await supabase.from("provider_profiles").select("display_name").eq("id", o).maybeSingle();
        const { data: pf } = pr ? { data: null } : await supabase.from("profiles").select("full_name").eq("id", o).maybeSingle();
        nav.setOptions({ title: pr?.display_name ?? pf?.full_name ?? "Messages" });
        setOther(o); setOtherName(pr?.display_name ?? pf?.full_name ?? "this person"); setIAmCustomer(conv.customer_id === me);
      }
      const { data } = await supabase.from("messages").select("id, sender_id, body, created_at").eq("conversation_id", id).order("created_at");
      setMsgs((data ?? []) as Msg[]);
      channel = supabase.channel(`thread-${id}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, (p) => add(p.new as Msg)).subscribe();
    })();
    return () => { if (channel) supabase.removeChannel(channel); };
  }, [id, nav]);

  async function send() {
    const body = text.trim();
    if (!body) return;
    setError(""); setText("");
    const { data, error: err } = await supabase.from("messages").insert({ conversation_id: id, sender_id: uid, body }).select("id, sender_id, body, created_at").single();
    if (err) { setText(body); return setError(err.message.startsWith("blocked") ? "You can no longer message this person." : err.message.startsWith("contact:") ? err.message.slice(8).trim() : "Message not sent. Please try again."); }
    add(data as Msg);
    callApi("/api/notifications/flush");
  }

  function report() {
    const REASONS = ["Felt unsafe", "Harassment or inappropriate messages", "No-show or unreliable", "Asked to pay or book outside the app", "Fake profile or false information", "Other"];
    Alert.alert(`Report ${otherName}`, "Choose a reason. Only our team sees this.", [
      ...REASONS.map((reason) => ({ text: reason, onPress: async () => {
        const r = await callApi("/api/report", { reported_id: other, conversation_id: id, reason });
        Alert.alert(r.ok ? "Thank you" : "Could not send your report.", r.ok ? "We received your report and our team will look into it. If you are in danger, call 911." : r.data.error ?? "");
      } })),
      { text: "Cancel", style: "cancel" as const },
    ]);
  }
  function block() {
    Alert.alert(`Block ${otherName}?`, "You won't be able to message or book each other.", [{ text: "Not now", style: "cancel" }, { text: "Block", style: "destructive", onPress: async () => { await supabase.from("user_blocks").insert({ blocker_id: uid, blocked_id: other }); Alert.alert("Blocked", `${otherName} is blocked.`); } }]);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      {other ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 8, backgroundColor: "#fff", borderBottomWidth: 1, borderColor: C.border }}>
          <View style={{ flexDirection: "row", gap: 18 }}>
            <Pressable onPress={report}><Text style={{ color: "#B4421A", fontWeight: "600", textDecorationLine: "underline" }}>Report</Text></Pressable>
            <Pressable onPress={block}><Text style={{ color: C.muted, fontWeight: "600", textDecorationLine: "underline" }}>Block</Text></Pressable>
          </View>
          {iAmCustomer ? <Pressable onPress={() => router.push({ pathname: "/book/[id]", params: { id: other } })} style={{ backgroundColor: C.green, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 8 }}><Text style={{ color: "#fff", fontWeight: "700" }}>Book</Text></Pressable> : null}
        </View>
      ) : null}
      <FlatList
        ref={list} data={msgs} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 16 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
        renderItem={({ item }) => {
          const mine = item.sender_id === uid;
          return (
            <View style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "80%", marginBottom: 8, backgroundColor: mine ? C.green : "#fff", borderWidth: mine ? 0 : 1, borderColor: C.border, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 9 }}>
              <Text style={{ color: mine ? "#fff" : C.text, fontSize: 16 }}>{item.body}</Text>
              <Text style={{ color: mine ? "rgba(255,255,255,0.8)" : C.muted, fontSize: 11, marginTop: 2 }}>{new Date(item.created_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</Text>
            </View>
          );
        }}
      />
      {error ? <Text style={{ color: C.red, paddingHorizontal: 16 }}>{error}</Text> : null}
      <View style={{ flexDirection: "row", padding: 10, borderTopWidth: 1, borderColor: C.border, backgroundColor: "#fff", alignItems: "flex-end" }}>
        <TextInput value={text} onChangeText={setText} placeholder="Write a message" multiline style={{ flex: 1, maxHeight: 110, borderWidth: 1, borderColor: C.border, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, fontSize: 16, color: C.text }} />
        <Pressable onPress={send} style={{ marginLeft: 8, backgroundColor: C.green, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 11 }}><Text style={{ color: "#fff", fontWeight: "700" }}>Send</Text></Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
