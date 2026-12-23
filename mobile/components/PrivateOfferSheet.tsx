import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { supabase, SERVICES, Service } from "../lib/supabase";
import { callApi } from "../lib/api";
import { C } from "../lib/theme";
import { Button, Err, Field } from "./ui";

type L = { id: string; service: Service; hourly_rate: number };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const okTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

// A caregiver sends one customer a private offer: their own price and time, ignoring their usual calendar (same as the website).
export default function PrivateOfferSheet({ uid, customerId, customerName, onClose }: { uid: string; customerId: string; customerName: string; onClose: () => void }) {
  const [listings, setListings] = useState<L[]>([]);
  const [listing, setListing] = useState("");
  const [day, setDay] = useState<Date | null>(null);
  const [time, setTime] = useState("18:00");
  const [hours, setHours] = useState("2");
  const [rate, setRate] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const days = Array.from({ length: 30 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; });

  useEffect(() => {
    supabase.from("provider_listings").select("id, service, hourly_rate").eq("provider_id", uid).order("created_at").then(({ data }) => {
      const ls = (data ?? []) as L[];
      setListings(ls);
      if (ls[0]) { setListing(ls[0].id); setRate(String(ls[0].hourly_rate)); }
    });
  }, [uid]);

  async function send() {
    setErr("");
    if (!day) return setErr("Choose a date.");
    if (!okTime(time)) return setErr("Use a time like 18:30 (24-hour).");
    const start = new Date(day); start.setHours(Number(time.slice(0, 2)), Number(time.slice(3, 5)), 0, 0);
    if (start.getTime() <= Date.now()) return setErr("Choose a time in the future.");
    setBusy(true);
    const r = await callApi("/api/offers", { action: "create", customer_id: customerId, listing_id: listing, starts_at: start.toISOString(), hours: Number(hours), hourly_rate: Number(rate), notes });
    setBusy(false);
    if (!r.ok) return setErr(r.data.error ?? "Could not send the offer.");
    setDone(true);
    setTimeout(onClose, 1500);
  }

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: "92%" }}>
          <Text style={{ fontSize: 20, fontWeight: "800", color: C.text }}>Private offer for {customerName}</Text>
          <Text style={{ color: C.muted, marginTop: 2, marginBottom: 8 }}>Set your own price and time. It works even outside your usual hours. If they accept, the booking is confirmed and their card is charged right away.</Text>
          <ScrollView keyboardShouldPersistTaps="handled">
            {listings.length > 1 ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                {listings.map((l) => (
                  <Pressable key={l.id} onPress={() => { setListing(l.id); setRate(String(l.hourly_rate)); }} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: listing === l.id ? C.green : C.border, backgroundColor: listing === l.id ? C.green : "#fff" }}>
                    <Text style={{ color: listing === l.id ? "#fff" : C.text, fontWeight: "700" }}>{SERVICES[l.service]}</Text>
                  </Pressable>
                ))}
              </View>
            ) : listings[0] ? <Text style={{ fontWeight: "700", color: C.text, marginBottom: 10 }}>{SERVICES[listings[0].service]}</Text> : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {days.map((d) => {
                const sel = day?.getTime() === d.getTime();
                return (
                  <Pressable key={d.getTime()} onPress={() => setDay(d)} style={{ width: 58, paddingVertical: 9, marginRight: 8, borderRadius: 14, alignItems: "center", borderWidth: 1, borderColor: sel ? C.green : C.border, backgroundColor: sel ? C.green : "#fff" }}>
                    <Text style={{ color: sel ? "#fff" : C.muted, fontSize: 12 }}>{WD[d.getDay()]}</Text>
                    <Text style={{ color: sel ? "#fff" : C.text, fontSize: 18, fontWeight: "800" }}>{d.getDate()}</Text>
                    <Text style={{ color: sel ? "#fff" : C.muted, fontSize: 12 }}>{MONTHS[d.getMonth()]}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}><Field label="Start (24h)" value={time} onChangeText={setTime} placeholder="18:00" maxLength={5} /></View>
              <View style={{ flex: 1 }}><Field label="Hours" value={hours} onChangeText={setHours} keyboardType="decimal-pad" /></View>
              <View style={{ flex: 1 }}><Field label="$ per hour" value={rate} onChangeText={setRate} keyboardType="decimal-pad" /></View>
            </View>
            <Field label="Note (optional)" value={notes} onChangeText={setNotes} multiline maxLength={500} style={{ minHeight: 70, textAlignVertical: "top" }} />
            <Err text={err} />
            {done ? <Text style={{ color: C.green, fontWeight: "700", marginBottom: 8 }}>Offer sent. They&apos;ll be notified.</Text> : null}
            <Button title="Send offer" onPress={send} busy={busy} disabled={done} />
            <View style={{ marginTop: 8, marginBottom: 6 }}><Button title="Close" kind="line" onPress={onClose} /></View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
