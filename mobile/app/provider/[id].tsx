import { useEffect, useRef, useState } from "react";
import { useEvent } from "expo";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { VideoView, useVideoPlayer } from "expo-video";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase, SERVICES, Service } from "../../lib/supabase";
import { C } from "../../lib/theme";
import { Button, Card, Chip, Err, Field } from "../../components/ui";
import { reliability } from "../../lib/reliability";
import { callApi } from "../../lib/api";

type Opt = { id: string; listing_id: string; label: string; extra_hourly: number };
const REASONS = ["Felt unsafe", "Harassment or inappropriate messages", "No-show or unreliable", "Asked to pay or book outside the app", "Fake profile or false information", "Other"];

function Intro({ url }: { url: string }) {
  const player = useVideoPlayer(url, (pl) => { pl.loop = false; });
  const ref = useRef<VideoView>(null);
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });
  const [muted, setMuted] = useState(false);
  // Our own small controls, so nothing covers the picture while it plays.
  return (
    <View style={{ width: "100%", aspectRatio: 16 / 9, maxHeight: 320, alignSelf: "center", borderRadius: 16, backgroundColor: "#000", marginTop: 10, overflow: "hidden" }}>
      <VideoView ref={ref} player={player} style={{ width: "100%", height: "100%" }} nativeControls={false} contentFit="contain" allowsPictureInPicture={false} />
      <Pressable onPress={() => (isPlaying ? player.pause() : player.play())} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }} accessibilityLabel={isPlaying ? "Pause video" : "Play video"}>
        {!isPlaying ? <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}><Ionicons name="play" size={34} color="#fff" style={{ marginLeft: 4 }} /></View> : null}
      </Pressable>
      <View style={{ position: "absolute", right: 8, bottom: 8, flexDirection: "row", gap: 8 }}>
        <Pressable onPress={() => { player.muted = !muted; setMuted(!muted); }} hitSlop={8} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}><Ionicons name={muted ? "volume-mute" : "volume-high"} size={18} color="#fff" /></Pressable>
        <Pressable onPress={() => ref.current?.enterFullscreen()} hitSlop={8} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}><Ionicons name="expand" size={18} color="#fff" /></Pressable>
      </View>
    </View>
  );
}

type Provider = { id: string; display_name: string; city: string | null; photo_url: string | null; cancel_hours: number; background_cleared: boolean | null; travel_radius_miles: number | null };
const BADGES: Record<string, string> = { cpr: "CPR certified", first_aid: "First aid certified", pet_first_aid: "Pet first aid certified", pet_cpr: "Pet CPR certified", childcare: "Childcare training", senior_care: "Senior care training", nursing: "Nursing license (CNA, LPN, RN)", education: "Teaching or early education" };
const badgeName = (t: string | null, l: string | null) => (t === "other" && l ? l : BADGES[t ?? ""] ?? l ?? "Certificate");
type Listing = { id: string; service: Service; hourly_rate: number; bio: string | null; min_hours: number; max_count: number | null; extra_rate: number | null; included_count: number | null };
type Review = { rating: number; comment: string | null; created_at: string; reviewer?: string | null };

export default function ProviderScreen() {
  const { id, listing: listingParam, report: reportParam } = useLocalSearchParams<{ id: string; listing?: string; report?: string }>();
  const insets = useSafeAreaInsets();
  const [sel, setSel] = useState<string | null>(null);
  const router = useRouter();
  const [p, setP] = useState<Provider | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [rel, setRel] = useState<ReturnType<typeof reliability>>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [opts, setOpts] = useState<Opt[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [badges, setBadges] = useState<{ id: string; text: string }[]>([]);
  const [showReviews, setShowReviews] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("provider_profiles").select("id, display_name, city, cancel_hours, photo_url, background_cleared, travel_radius_miles").eq("id", id).eq("status", "approved").maybeSingle();
      setP(data as Provider | null);
      const { data: ls } = await supabase.from("provider_listings").select("id, service, hourly_rate, bio, min_hours, max_count, extra_rate, included_count").eq("provider_id", id).order("hourly_rate");
      setListings((ls ?? []) as Listing[]);
      const { data: rv } = await supabase.rpc("provider_reviews", { p_provider: id });
      setReviews((rv ?? []) as Review[]);
      const { data: rs } = await supabase.from("provider_stats").select("accepted_count, caregiver_cancels").eq("provider_id", id).maybeSingle();
      setRel(reliability(rs?.accepted_count, rs?.caregiver_cancels));
      const lid = (ls ?? []).map((l) => l.id);
      if (lid.length) {
        const { data: o } = await supabase.from("listing_options").select("id, listing_id, label, extra_hourly").in("listing_id", lid).order("created_at");
        setOpts(((o ?? []) as Opt[]).map((x) => ({ ...x, extra_hourly: Number(x.extra_hourly) })));
      }
      const { data: md } = await supabase.from("provider_media").select("id, kind, badge_type, label").eq("provider_id", id).eq("status", "approved");
      setBadges((md ?? []).filter((m) => m.kind === "badge").map((m) => ({ id: m.id, text: badgeName(m.badge_type, m.label) })));
      if ((md ?? []).some((m) => m.kind === "video")) {
        const vr = await callApi<{ url: string | null }>("/api/provider/media", { action: "public_video", provider_id: id });
        setVideoUrl(vr.data.url ?? null);
      }
      setLoading(false);
    })();
  }, [id]);

  useEffect(() => { if (reportParam === "1") setShowReport(true); }, [reportParam]);

  async function message() {
    setError(""); setBusy(true);
    const { data: s } = await supabase.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) { setBusy(false); return; }
    const { data: existing } = await supabase.from("conversations").select("id").eq("customer_id", uid).eq("provider_id", id).maybeSingle();
    let cid = existing?.id as string | undefined;
    if (!cid) {
      const { data: created, error: err } = await supabase.from("conversations").insert({ customer_id: uid, provider_id: id }).select("id").single();
      if (err || !created) { setBusy(false); return setError(err?.message?.startsWith("blocked") ? "You can't message this caregiver." : "Only customer accounts can message caregivers."); }
      cid = created.id;
    }
    setBusy(false);
    router.push({ pathname: "/thread/[id]", params: { id: cid! } });
  }
  async function sendReport() {
    if (!reason) return Alert.alert("Please choose a reason.");
    setSending(true);
    const r = await callApi("/api/report", { reported_id: id, reason, details, from_listing: true });
    setSending(false);
    if (!r.ok) return Alert.alert("Could not send your report.", r.data.error ?? "");
    setShowReport(false); setReason(""); setDetails("");
    Alert.alert("Thank you", "We received your report and our team will look into it. If you are in danger, call 911.");
  }
  const book = (listing?: string) => router.push({ pathname: "/book/[id]", params: { id: String(id), ...(listing ? { listing } : {}) } });

  if (loading) return <ActivityIndicator style={{ marginTop: 60 }} color={C.green} />;
  if (!p) return <Text style={{ padding: 24, color: C.text }}>This caregiver isn&apos;t available.</Text>;
  const avg = reviews.length ? reviews.reduce((x, r) => x + r.rating, 0) / reviews.length : 0;
  // Only the service the customer came for (like the website); all of them only if they opened the profile directly.
  const shownListings = listings.some((l) => l.id === listingParam) ? listings.filter((l) => l.id === listingParam) : listings;
  const chosen = shownListings.find((l) => l.id === sel) ?? shownListings[0];
  const first = p.display_name.split(" ")[0];
  const chosenOpts = chosen ? opts.filter((o) => o.listing_id === chosen.id) : [];
  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110, maxWidth: 720, width: "100%", alignSelf: "center" }}>
      <Card style={{ padding: 18 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Image source={p.photo_url ? { uri: p.photo_url } : undefined} style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: C.greenSoft }} contentFit="cover" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 22, fontWeight: "800", color: C.text }}>{p.display_name}</Text>
            {reviews.length ? (
              <Pressable onPress={() => setShowReviews(true)}><Text style={{ color: C.text, fontWeight: "600", textDecorationLine: "underline" }}><Text style={{ color: "#E0A21F" }}>★</Text> {avg.toFixed(1)} <Text style={{ color: C.muted, fontWeight: "400" }}>({reviews.length} review{reviews.length === 1 ? "" : "s"})</Text></Text></Pressable>
            ) : <Text style={{ color: C.muted }}>New caregiver</Text>}
            <Text style={{ color: C.muted, marginTop: 4 }}>{p.city ?? ""}{p.city && p.travel_radius_miles ? " · " : ""}{p.travel_radius_miles ? `travels up to ${p.travel_radius_miles} miles` : ""}</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
          {p.background_cleared ? <Chip text="✓ Background checked" bg="#E6EEF7" color="#1F4F82" /> : null}
          {badges.map((b) => <Chip key={b.id} text={`★ ${b.text}`} bg={C.amberBg} color={C.amberText} />)}
          {rel ? <Chip text={rel.text} bg={rel.tone === "good" ? C.greenSoft : C.amberBg} color={rel.tone === "good" ? C.greenDark : C.amberText} /> : null}
        </View>
        {shownListings.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14 }} contentContainerStyle={{ gap: 8 }}>
            {shownListings.map((l) => {
              const on = l.id === chosen?.id;
              return (
                <Pressable key={l.id} onPress={() => setSel(l.id)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: on ? C.green : C.border, backgroundColor: on ? C.green : "#fff" }}>
                  <Text style={{ color: on ? "#fff" : C.text, fontWeight: "700" }}>{SERVICES[l.service]}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
        {chosen ? (
          <View style={{ marginTop: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#F3EFE4", borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12 }}>
            <Text style={{ fontSize: 17, fontWeight: "800", color: C.text }}>{SERVICES[chosen.service]}</Text>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ fontSize: 22, fontWeight: "800", color: C.green }}>${Number(chosen.hourly_rate).toFixed(0)}<Text style={{ fontSize: 14, color: C.muted, fontWeight: "600" }}>/hr</Text></Text>
              <Text style={{ color: C.muted, fontSize: 13 }}>{Number(chosen.min_hours) > 1 ? `${Number(chosen.min_hours)} hour minimum` : "1 hour minimum"}</Text>
            </View>
          </View>
        ) : null}
      </Card>
      <Card style={{ padding: 18 }}>
        <Text style={{ fontSize: 19, fontWeight: "800", color: C.text }}>About {first}</Text>
        {videoUrl ? <Intro url={videoUrl} /> : null}
        <Text style={{ color: C.text, fontSize: 16, lineHeight: 24, marginTop: 10 }}>{chosen?.bio || "This caregiver hasn't added a description yet."}</Text>
        {chosenOpts.length ? (
          <View style={{ marginTop: 10 }}>
            {chosenOpts.map((o) => <Text key={o.id} style={{ color: C.text }}>• {o.label}{o.extra_hourly > 0 ? `  (+$${o.extra_hourly.toFixed(0)}/hr)` : ""}</Text>)}
          </View>
        ) : null}
        <Text style={{ color: C.muted, fontSize: 12, marginTop: 12 }}>Caregivers are independent and write their own profiles. Nurtche does not guarantee any caregiver&apos;s identity, qualifications or conduct.</Text>
        <View style={{ marginTop: 12, gap: 8 }}>
          <Text style={{ backgroundColor: "#F3EFE4", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, color: C.text }}>✓ Free cancellation up to {p.cancel_hours} hr before</Text>
          <Text style={{ backgroundColor: "#F3EFE4", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, color: C.text }}>✓ Message before you book</Text>
        </View>
        <Pressable onPress={() => setShowReport(true)} style={{ marginTop: 12, alignSelf: "flex-end" }}><Text style={{ color: C.muted, fontWeight: "600", textDecorationLine: "underline", fontSize: 13 }}>Report</Text></Pressable>
      </Card>
      <Err text={error} />
      <Card style={{ padding: 18 }}>
        <Text style={{ fontSize: 19, fontWeight: "800", color: C.text, marginBottom: 6 }}>Reviews</Text>
        {reviews.length === 0 ? <Text style={{ color: C.muted }}>No reviews yet.</Text> : reviews.map((r, i) => (
          <View key={i} style={{ borderTopWidth: i ? 1 : 0, borderColor: C.border, paddingVertical: 10 }}>
            <Text style={{ fontWeight: "700", color: C.text }}>{"★".repeat(r.rating)}{r.reviewer ? `  ${r.reviewer}` : ""}</Text>
            {r.comment ? <Text style={{ color: C.text, marginTop: 4 }}>{r.comment}</Text> : null}
          </View>
        ))}
      </Card>
      <Modal visible={showReviews} animationType="slide" transparent onRequestClose={() => setShowReviews(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }} onPress={() => setShowReviews(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: "80%" }}>
            <Text style={{ fontSize: 20, fontWeight: "800", color: C.text }}>Recent reviews</Text>
            <Text style={{ color: C.muted, marginBottom: 10 }}>{p.display_name}{reviews.length ? ` · ★ ${avg.toFixed(1)} (${reviews.length})` : ""}</Text>
            <ScrollView>
              {reviews.map((r, i) => (
                <View key={i} style={{ borderTopWidth: 1, borderColor: C.border, paddingVertical: 10 }}>
                  <Text style={{ fontWeight: "700", color: C.text }}>{"★".repeat(r.rating)}{r.reviewer ? `  ${r.reviewer}` : ""}</Text>
                  {r.comment ? <Text style={{ color: C.text, marginTop: 4 }}>{r.comment}</Text> : null}
                </View>
              ))}
            </ScrollView>
            <View style={{ marginTop: 12 }}><Button title="Close" kind="line" onPress={() => setShowReviews(false)} /></View>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={showReport} animationType="slide" transparent onRequestClose={() => setShowReport(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }} onPress={() => setShowReport(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: "90%" }}>
            <Text style={{ fontSize: 20, fontWeight: "800", color: C.text }}>Report {p.display_name}</Text>
            <Text style={{ color: C.muted, marginBottom: 10 }}>Only our team sees this. They are not told who reported them.</Text>
            <ScrollView keyboardShouldPersistTaps="handled">
              {REASONS.map((x) => (
                <Pressable key={x} onPress={() => setReason(x)} style={{ paddingVertical: 10, flexDirection: "row", alignItems: "center" }}>
                  <Text style={{ color: C.green, fontSize: 18, width: 26 }}>{reason === x ? "●" : "○"}</Text>
                  <Text style={{ color: C.text, flex: 1 }}>{x}</Text>
                </Pressable>
              ))}
              <Field label="Details (optional)" value={details} onChangeText={setDetails} multiline maxLength={2000} style={{ minHeight: 80, textAlignVertical: "top" }} />
            </ScrollView>
            <Button title="Send report" onPress={sendReport} busy={sending} />
            <View style={{ marginTop: 8 }}><Button title="Cancel" kind="line" onPress={() => setShowReport(false)} /></View>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
    <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", gap: 10, padding: 12, paddingBottom: 12 + insets.bottom, backgroundColor: C.bg ?? "#FBF8F2", borderTopWidth: 1, borderColor: C.border }}>
      <View style={{ flex: 1 }}><Button title="Message" kind="line" onPress={message} busy={busy} /></View>
      <View style={{ flex: 1.4 }}><Button title="Book now" onPress={() => book(chosen?.id)} /></View>
    </View>
    </View>
  );
}
