import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { VideoView, useVideoPlayer } from "expo-video";
import { supabase } from "../lib/supabase";
import { callApi } from "../lib/api";
import { C } from "../lib/theme";
import { Button, Card, Chip } from "./ui";

type Item = { id: string; kind: "video" | "badge"; badge_type: string | null; label: string | null; status: "pending" | "approved" | "rejected"; reject_reason: string | null; url: string | null };
const BADGES: Record<string, string> = { cpr: "CPR certified", first_aid: "First aid certified", pet_first_aid: "Pet first aid certified", pet_cpr: "Pet CPR certified", childcare: "Childcare training", senior_care: "Senior care training", nursing: "Nursing license (CNA, LPN, RN)", education: "Teaching or early education" };
const WORD = { pending: "Waiting for approval", approved: "Approved", rejected: "Not approved" };
const TONE = { pending: [C.amberBg, C.amberText], approved: [C.greenSoft, C.greenDark], rejected: ["#FADCD4", "#9C2F0E"] } as const;

function Preview({ url }: { url: string }) {
  const player = useVideoPlayer(url, (pl) => { pl.loop = false; });
  return <VideoView player={player} style={{ width: "100%", aspectRatio: 16 / 9, maxHeight: 220, borderRadius: 12, backgroundColor: "#000", marginBottom: 8 }} nativeControls contentFit="contain" allowsPictureInPicture={false} />;
}

// Optional intro video and certificate badges, like the website. Badges wait for approval; the video shows right away.
export default function MediaEditor() {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [type, setType] = useState("cpr");
  const [ownOnly, setOwnOnly] = useState(false);

  const load = useCallback(async () => {
    const r = await callApi<{ items: Item[] }>("/api/provider/media", { action: "list" });
    if (r.ok) setItems(r.data.items);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function upload(kind: "video" | "badge", a: ImagePicker.ImagePickerAsset) {
    setBusy(kind); setMsg("");
    const contentType = a.mimeType ?? (kind === "video" ? "video/mp4" : "image/jpeg");
    const buf = await (await fetch(a.uri)).arrayBuffer();
    const u = await callApi<{ path: string; token: string }>("/api/provider/media", { action: "upload_url", kind, contentType, size: buf.byteLength });
    if (!u.ok) { setBusy(""); return setMsg(u.data.error ?? "Could not upload."); }
    const { error } = await supabase.storage.from("caregiver-media").uploadToSignedUrl(u.data.path, u.data.token, buf, { contentType });
    if (error) { setBusy(""); return setMsg("The upload failed. Please try again."); }
    const s = await callApi("/api/provider/media", { action: "submit", kind, path: u.data.path, badge_type: type, label: "" });
    setBusy("");
    if (!s.ok) return setMsg(s.data.error ?? "Could not save.");
    setMsg(kind === "video" ? "Your intro video is on your profile." : "Sent. We will review it soon, and it appears on your profile once approved.");
    load();
  }
  async function pick(kind: "video" | "badge", from: "camera" | "library") {
    if (kind === "video" && !ownOnly) return setMsg("Please confirm the video is only about you.");
    const perm = from === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setMsg(from === "camera" ? "Please allow camera access in your phone settings." : "Please allow photo access in your phone settings.");
    const opts: ImagePicker.ImagePickerOptions = kind === "video"
      ? { mediaTypes: ["videos"], videoMaxDuration: 60, quality: 0.6 }
      : { mediaTypes: ["images"], quality: 0.8 };
    const r = from === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!r.canceled && r.assets[0]) upload(kind, r.assets[0]);
  }
  function remove(id: string) {
    Alert.alert("Remove this?", "", [{ text: "Cancel", style: "cancel" }, { text: "Remove", style: "destructive", onPress: async () => { await callApi("/api/provider/media", { action: "delete", id }); load(); } }]);
  }

  const video = items.find((i) => i.kind === "video");
  const badges = items.filter((i) => i.kind === "badge");
  const chip = (i: Item) => <Chip text={WORD[i.status]} bg={TONE[i.status][0]} color={TONE[i.status][1]} />;
  return (
    <>
      <Card>
        <Text style={{ fontWeight: "700", color: C.text }}>Intro video <Text style={{ color: C.muted, fontWeight: "400" }}>Optional</Text></Text>
        <Text style={{ color: C.muted, marginVertical: 6 }}>A short hello, 30 to 60 seconds, under 50 MB. It shows on your profile right away. It must show and feature only you, with no other people, no children or clients, no links, phone numbers or ads.</Text>
        <Pressable onPress={() => setOwnOnly(!ownOnly)} style={{ flexDirection: "row", gap: 10, marginBottom: 10 }}>
          <Text style={{ color: C.green, fontSize: 20 }}>{ownOnly ? "☑" : "☐"}</Text>
          <Text style={{ flex: 1, color: C.text }}>I confirm this video is only an introduction of me. It shows no other people, no children and no clients, and has no links, contact details or ads.</Text>
        </Pressable>
        {video ? (
          <View style={{ marginBottom: 10 }}>
            {video.url ? <Preview url={video.url} /> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>{chip(video)}<Pressable onPress={() => remove(video.id)}><Text style={{ color: C.red, fontWeight: "700", textDecorationLine: "underline" }}>Remove</Text></Pressable></View>
            {video.status === "rejected" && video.reject_reason ? <Text style={{ color: C.red, marginTop: 4 }}>{video.reject_reason}</Text> : null}
          </View>
        ) : null}
        <View style={{ gap: 8 }}>
          <Button title={busy === "video" ? "Uploading…" : video ? "Record a new video" : "Record a video"} onPress={() => pick("video", "camera")} busy={busy === "video"} />
          <Button title={video ? "Replace from my phone" : "Choose a video from my phone"} kind="line" onPress={() => pick("video", "library")} disabled={!!busy} />
        </View>
      </Card>
      <Card>
        <Text style={{ fontWeight: "700", color: C.text }}>Badges <Text style={{ color: C.muted, fontWeight: "400" }}>Optional</Text></Text>
        <Text style={{ color: C.muted, marginVertical: 6 }}>Upload a photo of a certificate or license. Only our team sees the file. Approved badges show on your profile.</Text>
        {badges.map((b) => (
          <View key={b.id} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderColor: C.border }}>
            <Text style={{ fontWeight: "600", color: C.text }}>{b.badge_type === "other" && b.label ? b.label : BADGES[b.badge_type ?? ""] ?? b.label ?? "Badge"}</Text>
            {chip(b)}
            <Pressable onPress={() => remove(b.id)} style={{ marginLeft: "auto" }}><Text style={{ color: C.red, fontWeight: "700", textDecorationLine: "underline" }}>Remove</Text></Pressable>
            {b.status === "rejected" && b.reject_reason ? <Text style={{ color: C.red, width: "100%" }}>{b.reject_reason}</Text> : null}
          </View>
        ))}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 10 }}>
          {Object.entries(BADGES).map(([k, v]) => (
            <Pressable key={k} onPress={() => setType(k)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: type === k ? C.green : C.border, backgroundColor: type === k ? C.green : "#fff" }}>
              <Text style={{ color: type === k ? "#fff" : C.text, fontWeight: "600" }}>{v}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ gap: 8 }}>
          <Button title={busy === "badge" ? "Uploading…" : "Take a photo of certificate"} onPress={() => pick("badge", "camera")} busy={busy === "badge"} />
          <Button title="Choose a photo from my phone" kind="line" onPress={() => pick("badge", "library")} disabled={!!busy} />
        </View>
      </Card>
      {msg ? <Text style={{ color: C.green, fontWeight: "600", marginBottom: 8 }}>{msg}</Text> : null}
    </>
  );
}
