import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { VideoView, useVideoPlayer } from "expo-video";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { supabase, SERVICES, Service } from "../../lib/supabase";
import { C } from "../../lib/theme";
import { Button, Card, Chip, Err, Field } from "../../components/ui";
import { reliability } from "../../lib/reliability";
import { callApi } from "../../lib/api";

type Opt = { id: string; listing_id: string; label: string; extra_hourly: number };
const REASONS = ["Felt unsafe", "Harassment or inappropriate messages", "No-show or unreliable", "Asked to pay or book outside the app", "Fake profile or false information", "Other"];

function Intro({ url }: { url: string }) {
  const player = useVideoPlayer(url, (pl) => { pl.loop = false; });
  return <VideoView player={player} style={{ width: "100%", height: 220, borderRadius: 16, backgroundColor: "#000", marginBottom: 14 }} nativeControls contentFit="contain" allowsPictureInPicture={false} />;
}

type Provider = { id: string; display_name: string; city: string | null; photo_url: string | null; cancel_hours: number; background_cleared: boolean | null; travel_radius_miles: number | null };
const BADGES: Record<string, string> = { cpr: "CPR certified", first_aid: "First aid certified", pet_first_aid: "Pet first aid certified", childcare: "Childcare training", senior_care: "Senior care training", nursing: "Nursing license (CNA, LPN, RN)", education: "Teaching or early education" };
const badgeName = (t: string | null, l: string | null) => (t === "other" && l ? l : BADGES[t ?? ""] ?? l ?? "Certificate");
type Listing = { id: string; service: Service; hourly_rate: number; bio: string | null; min_hours: number; max_count: number | null; extra_rate: number | null; included_count: number | null };
type Review = { rating: number; comment: string | null; created_at: string; reviewer?: string | null };

export default function ProviderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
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
  const avg = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <View style={{ alignItems: "center", marginBottom: 14 }}>
        <Image source={p.photo_url ? { uri: p.photo_url } : undefined} style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: C.greenSoft }} contentFit="cover" />
        <Text style={{ fontSize: 24, fontWeight: "800", color: C.text, marginTop: 10 }}>{p.display_name}</Text>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Text style={{ color: C.muted }}>{p.city ?? ""}{reviews.length && p.city ? "  ·  " : ""}</Text>
          {reviews.length ? <Pressable onPress={() => setShowReviews(true)}><Text style={{ color: C.green, fontWeight: "700", textDecorationLine: "underline" }}>★ {avg.toFixed(1)} ({reviews.length})</Text></Pressable> : null}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10, justifyContent: "center" }}>
          <Chip text="Approved by Nurtche" />
          {p.background_cleared ? <Chip text="✓ Background checked" /> : null}
          {badges.map((b) => <Chip key={b.id} text={`★ ${b.text}`} bg={C.amberBg} color={C.amberText} />)}
          {rel ? <Chip text={rel.text} bg={rel.tone === "good" ? C.greenSoft : C.amberBg} color={rel.tone === "good" ? C.greenDark : C.amberText} /> : null}
        </View>
        {p.travel_radius_miles ? <Text style={{ color: C.muted, marginTop: 8 }}>Travels up to {p.travel_radius_miles} miles</Text> : null}
      </View>
      {videoUrl ? <Intro url={videoUrl} /> : null}
      <Err text={error} />
      <Button title="Send a message" kind="line" onPress={message} busy={busy} />
      <Text style={{ fontSize: 18, fontWeight: "700", color: C.text, marginTop: 20, marginBottom: 10 }}>Services</Text>
      {listings.map((l) => (
        <Card key={l.id}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ fontWeight: "700", fontSize: 16, color: C.text }}>{SERVICES[l.service]}</Text>
            <Text style={{ fontWeight: "800", color: C.green }}>${Number(l.hourly_rate).toFixed(0)}/hr</Text>
          </View>
          {l.bio ? <Text style={{ color: C.muted, marginVertical: 8 }}>{l.bio}</Text> : null}
          {opts.filter((o) => o.listing_id === l.id).length ? (
            <View style={{ marginBottom: 8 }}>
              {opts.filter((o) => o.listing_id === l.id).map((o) => (
                <Text key={o.id} style={{ color: C.text }}>• {o.label}{o.extra_hourly > 0 ? `  (+$${o.extra_hourly.toFixed(0)}/hr)` : ""}</Text>
              ))}
            </View>
          ) : null}
          <Text style={{ color: C.muted, marginBottom: 10 }}>Minimum {Number(l.min_hours)} hr{Number(l.min_hours) === 1 ? "" : "s"}. Free cancellation up to {p.cancel_hours} hrs before.</Text>
          <Button title="Request this service" onPress={() => book(l.id)} />
        </Card>
      ))}
      <Text style={{ color: C.muted, fontSize: 12, marginTop: 4 }}>✓ Message before you book. Caregivers are independent and write their own profiles. Nurtche does not guarantee any caregiver&apos;s identity, qualifications or conduct.</Text>
      <Text style={{ fontSize: 18, fontWeight: "700", color: C.text, marginTop: 16, marginBottom: 10 }}>Reviews</Text>
      {reviews.length === 0 ? <Text style={{ color: C.muted }}>No reviews yet.</Text> : reviews.map((r, i) => (
        <Card key={i}><Text style={{ fontWeight: "700", color: C.text }}>{"★".repeat(r.rating)}{r.reviewer ? `  ${r.reviewer}` : ""}</Text>{r.comment ? <Text style={{ color: C.text, marginTop: 4 }}>{r.comment}</Text> : null}</Card>
      ))}
      <Pressable onPress={() => setShowReport(true)} style={{ marginTop: 18, alignSelf: "center" }}><Text style={{ color: "#B4421A", fontWeight: "600", textDecorationLine: "underline" }}>Report this caregiver</Text></Pressable>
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
  );
}
