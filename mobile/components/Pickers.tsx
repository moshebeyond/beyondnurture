import { ReactNode, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { C } from "../lib/theme";

const box = { borderWidth: 1, borderColor: C.border, borderRadius: 12, backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 13, flexDirection: "row", alignItems: "center", justifyContent: "space-between" } as const;
export const Label = ({ children }: { children: ReactNode }) => <Text style={{ fontWeight: "700", color: C.text, marginBottom: 6, fontSize: 14 }}>{children}</Text>;

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: "85%", width: "100%", maxWidth: 520, alignSelf: "center" }}>
          <Text style={{ fontSize: 20, fontWeight: "800", color: C.text, marginBottom: 8 }}>{title}</Text>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// A dropdown that looks like the website's select: tap, pick one from a list.
export function SelectField({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o.value === value)?.label ?? "";
  return (
    <View style={{ marginBottom: 12 }}>
      <Label>{label}</Label>
      <Pressable onPress={() => setOpen(true)} style={box}><Text style={{ color: C.text, fontSize: 16 }}>{cur}</Text><Text style={{ color: C.muted }}>▾</Text></Pressable>
      {open ? (
        <Sheet title={label} onClose={() => setOpen(false)}>
          <ScrollView>
            {options.map((o) => (
              <Pressable key={o.value} onPress={() => { onChange(o.value); setOpen(false); }} style={{ paddingVertical: 13, flexDirection: "row", alignItems: "center" }}>
                <Text style={{ color: C.green, fontSize: 18, width: 28 }}>{o.value === value ? "●" : "○"}</Text>
                <Text style={{ color: C.text, fontSize: 16 }}>{o.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Sheet>
      ) : null}
    </View>
  );
}

const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const t12 = (min: number) => `${Math.floor(min / 60) % 12 || 12}:${pad(min % 60)} ${min >= 720 ? "pm" : "am"}`;
const TIMES = Array.from({ length: 96 }, (_, i) => i * 15).filter((m) => m >= 360 && m <= 23 * 60);
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

// Same calendar and From/To times as the website's "When" filter.
export function WhenField({ date, time, until, onChange }: { date: string; time: string; until: string; onChange: (d: string, t: string, u: string) => void }) {
  const [open, setOpen] = useState(false);
  const [now] = useState(() => new Date());
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const first = new Date(view.y, view.m, 1).getDay();
  const count = new Date(view.y, view.m + 1, 0).getDate();
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const step = (n: number) => setView((v) => { const d = new Date(v.y, v.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const label = date
    ? `${new Date(`${date}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}${time ? `, ${t12(mins(time))}${until ? ` – ${t12(mins(until))}` : ""}` : ""}`
    : "Any day";
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  const chip = (on: boolean) => ({ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: on ? C.green : C.border, backgroundColor: on ? C.green : "#fff", marginRight: 8 } as const);
  return (
    <View style={{ marginBottom: 12 }}>
      <Label>When</Label>
      <Pressable onPress={() => setOpen(true)} style={box}><Text style={{ color: C.text, fontSize: 16 }}>{label}</Text><Text style={{ color: C.muted }}>▾</Text></Pressable>
      {open ? (
        <Sheet title="When do you need care?" onClose={() => setOpen(false)}>
          <ScrollView>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <Pressable onPress={() => step(-1)} hitSlop={10}><Text style={{ fontSize: 26, color: C.green, paddingHorizontal: 12 }}>‹</Text></Pressable>
              <Text style={{ fontWeight: "800", fontSize: 17, color: C.text }}>{MONTHS[view.m]} {view.y}</Text>
              <Pressable onPress={() => step(1)} hitSlop={10}><Text style={{ fontSize: 26, color: C.green, paddingHorizontal: 12 }}>›</Text></Pressable>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {DAYS.map((d) => <Text key={d} style={{ width: "14.2857%", textAlign: "center", color: C.muted, fontWeight: "700", fontSize: 12, paddingVertical: 4 }}>{d}</Text>)}
              {cells.map((d, i) => {
                if (d == null) return <View key={`b${i}`} style={{ width: "14.2857%", aspectRatio: 1 }} />;
                const s = `${view.y}-${pad(view.m + 1)}-${pad(d)}`;
                const past = s < todayStr, sel = s === date;
                return (
                  <View key={s} style={{ width: "14.2857%", aspectRatio: 1, padding: 2 }}>
                    <Pressable disabled={past} onPress={() => onChange(s, time, until)} style={{ flex: 1, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: sel ? C.green : "#fff", borderWidth: 1, borderColor: sel ? C.green : past ? "transparent" : "rgba(16,124,101,0.4)" }}>
                      <Text style={{ fontWeight: "700", color: sel ? "#fff" : past ? "#B8C0B4" : C.text }}>{d}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
            <Text style={{ fontWeight: "700", color: C.text, marginTop: 14, marginBottom: 6 }}>From</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Pressable onPress={() => onChange(date, "", "")} style={chip(!time)}><Text style={{ color: !time ? "#fff" : C.text, fontWeight: "600" }}>Any</Text></Pressable>
              {TIMES.map((m) => <Pressable key={m} onPress={() => onChange(date, hhmm(m), until && until <= hhmm(m) ? "" : until)} style={chip(time === hhmm(m))}><Text style={{ color: time === hhmm(m) ? "#fff" : C.text, fontWeight: "600" }}>{t12(m)}</Text></Pressable>)}
            </ScrollView>
            <Text style={{ fontWeight: "700", color: time ? C.text : C.muted, marginTop: 14, marginBottom: 6 }}>To</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Pressable disabled={!time} onPress={() => onChange(date, time, "")} style={[chip(!until), !time && { opacity: 0.5 }]}><Text style={{ color: !until ? "#fff" : C.text, fontWeight: "600" }}>{time ? "Any" : "From first"}</Text></Pressable>
              {time ? TIMES.filter((m) => hhmm(m) > time).map((m) => <Pressable key={m} onPress={() => onChange(date, time, hhmm(m))} style={chip(until === hhmm(m))}><Text style={{ color: until === hhmm(m) ? "#fff" : C.text, fontWeight: "600" }}>{t12(m)}</Text></Pressable>) : null}
            </ScrollView>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 18 }}>
              <Pressable onPress={() => onChange("", "", "")}><Text style={{ fontWeight: "700", color: C.text, textDecorationLine: "underline" }}>Clear</Text></Pressable>
              <Pressable onPress={() => setOpen(false)} style={{ backgroundColor: C.green, borderRadius: 999, paddingHorizontal: 26, paddingVertical: 11 }}><Text style={{ color: "#fff", fontWeight: "700" }}>Done</Text></Pressable>
            </View>
          </ScrollView>
        </Sheet>
      ) : null}
    </View>
  );
}
