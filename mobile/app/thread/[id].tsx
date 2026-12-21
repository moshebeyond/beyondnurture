import { useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { supabase } from "../../lib/supabase";
import { callApi } from "../../lib/api";
import { C } from "../../lib/theme";

type Msg = { id: string; sender_id: string; body: string; created_at: string };

export default function Thread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const nav = useNavigation();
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
    if (err) { setText(body); return setError(err.message.startsWith("blocked") ? "You can't message this person." : "Message not sent. Please try again."); }
    add(data as Msg);
    callApi("/api/notifications/flush");
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <FlatList
        ref={list} data={msgs} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 16 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
        renderItem={({ item }) => {
          const mine = item.sender_id === uid;
          return (
            <View style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "80%", marginBottom: 8, backgroundColor: mine ? C.green : "#fff", borderWidth: mine ? 0 : 1, borderColor: C.border, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 9 }}>
              <Text style={{ color: mine ? "#fff" : C.text, fontSize: 16 }}>{item.body}</Text>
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
