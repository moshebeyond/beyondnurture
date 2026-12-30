import { Pressable, Text, View } from "react-native";
import { C } from "../lib/theme";

export const LANGUAGES = ["English", "Yiddish", "Hebrew", "Spanish", "Russian", "French", "Haitian Creole", "Arabic", "Chinese", "Polish", "Portuguese", "Hindi", "Urdu", "Bengali", "Korean", "Italian", "Ukrainian"];

// Tap to choose the languages you speak (or want).
export default function LanguageChips({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
      {LANGUAGES.map((l) => {
        const on = value.includes(l);
        return (
          <Pressable key={l} onPress={() => onChange(on ? value.filter((x) => x !== l) : [...value, l])} style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? C.green : C.border, backgroundColor: on ? C.green : "#fff", paddingHorizontal: 14, paddingVertical: 9, marginRight: 8, marginBottom: 8 }}>
            <Text style={{ color: on ? "#fff" : C.text, fontWeight: "600" }}>{l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
