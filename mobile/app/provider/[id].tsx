import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, ScrollView, Text, View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { supabase, SERVICES, Service } from "../../lib/supabase";
import { C } from "../../lib/theme";
import { Button, Card, Chip, Err } from "../../components/ui";
import { reliability } from "../../lib/reliability";

type Provider = { id: string; display_name: string; city: string | null; photo_url: string | null; cancel_hours: number; background_cleared: boolean | null };
type Listing = { id: string; service: Service; hourly_rate: number; bio: string | null; min_hours: number; max_count: number | null; extra_rate: number | null; included_count: number | null };
type Review = { rating: number; comment: string | null; created_at: string; reviewer_name?: string | null };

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

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("provider_profiles").select("id, display_name, city, cancel_hours, photo_url, background_cleared").eq("id", id).eq("status", "approved").maybeSingle();
      setP(data as Provider | null);
      const { data: ls } = await supabase.from("provider_listings").select("id, service, hourly_rate, bio, min_hours, max_count, extra_rate, included_count").eq("provider_id", id).order("hourly_rate");
      setListings((ls ?? []) as Listing[]);
      const { data: rv } = await supabase.rpc("provider_reviews", { p_provider: id });
      setReviews((rv ?? []) as Review[]);
      const { data: rs } = await supabase.from("provider_stats").select("accepted_count, caregiver_cancels").eq("provider_id", id).maybeSingle();
      setRel(reliability(rs?.accepted_count, rs?.caregiver_cancels));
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
  // Booking opens the website's secure booking page until the native booking screen ships.
  const book = (listing?: string) => WebBrowser.openBrowserAsync(`https://nurtche.com/book/${id}${listing ? `?listing=${listing}` : ""}`);

  if (loading) return <ActivityIndicator style={{ marginTop: 60 }} color={C.green} />;
  if (!p) return <Text style={{ padding: 24, color: C.text }}>This caregiver isn&apos;t available.</Text>;
  const avg = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <View style={{ alignItems: "center", marginBottom: 14 }}>
        <Image source={p.photo_url ? { uri: p.photo_url } : undefined} style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: C.greenSoft }} contentFit="cover" />
        <Text style={{ fontSize: 24, fontWeight: "800", color: C.text, marginTop: 10 }}>{p.display_name}</Text>
        <Text style={{ color: C.muted }}>{p.city ?? ""}{reviews.length ? `  ·  ★ ${avg.toFixed(1)} (${reviews.length})` : ""}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10, justifyContent: "center" }}>
          <Chip text="Approved by Nurtche" />
          {p.background_cleared ? <Chip text="✓ Background checked" /> : null}
          {rel ? <Chip text={rel.text} bg={rel.tone === "good" ? C.greenSoft : C.amberBg} color={rel.tone === "good" ? C.greenDark : C.amberText} /> : null}
        </View>
      </View>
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
          <Text style={{ color: C.muted, marginBottom: 10 }}>Minimum {Number(l.min_hours)} hr{Number(l.min_hours) === 1 ? "" : "s"}. Free cancellation up to {p.cancel_hours} hrs before.</Text>
          <Button title="Request this service" onPress={() => book(l.id)} />
        </Card>
      ))}
      <Text style={{ fontSize: 18, fontWeight: "700", color: C.text, marginTop: 12, marginBottom: 10 }}>Reviews</Text>
      {reviews.length === 0 ? <Text style={{ color: C.muted }}>No reviews yet.</Text> : reviews.map((r, i) => (
        <Card key={i}><Text style={{ fontWeight: "700", color: C.text }}>{"★".repeat(r.rating)}</Text>{r.comment ? <Text style={{ color: C.text, marginTop: 4 }}>{r.comment}</Text> : null}</Card>
      ))}
    </ScrollView>
  );
}
