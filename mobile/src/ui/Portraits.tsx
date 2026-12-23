import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";
import { Platform, View, type HostInstance } from "react-native";
import { captureRef } from "react-native-view-shot";
import { saveLookPictures, type Look, type Wardrobe } from "@/lib/character";
import { Character, CharacterHead } from "@/ui/Character";
import { colors } from "@/theme";

export type PortraitsHandle = {
  /** Takes and uploads the pictures friends see. True once they're saved. */
  save: (uid: string) => Promise<boolean>;
};

function toBytes(b64: string): ArrayBuffer {
  const bin = globalThis.atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** A picture at one height, as WebP: about an eighth of the size of a PNG. */
async function webp(uri: string, height: number): Promise<ArrayBuffer> {
  const image = await ImageManipulator.manipulate(uri).resize({ height }).renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.WEBP, compress: 0.85, base64: true });
  return toBytes(base64!);
}

/**
 * Two drawings of the hunter to take pictures from: the whole of them, and their face. They sit behind
 * whatever the screen draws next, so nobody sees them. The web preview can't take pictures.
 */
export function Portraits({ ref, wardrobe, look, onReady }: { ref: Ref<PortraitsHandle>; wardrobe: Wardrobe; look: Look; onReady?: () => void }) {
  const full = useRef<HostInstance>(null);
  const face = useRef<HostInstance>(null);
  const drawn = useRef({ full: null as Look | null, face: null as Look | null });
  const now = useRef(look);
  // Before the drawings below say they are ready for it.
  useLayoutEffect(() => {
    now.current = look;
  }, [look]);
  const ready = () => drawn.current.full === now.current && drawn.current.face === now.current;
  const done = (part: "full" | "face") => {
    drawn.current[part] = look;
    if (ready()) onReady?.();
  };
  useImperativeHandle(ref, () => ({
    async save(uid) {
      if (Platform.OS === "web") return false;
      // The art may still be loading on a slow signal. Ten seconds, then leave the pictures for next time.
      for (let i = 0; i < 50 && !ready(); i++) await new Promise((r) => setTimeout(r, 200));
      if (!ready()) return false;
      try {
        const [a, b] = await Promise.all([captureRef(full, { format: "png", result: "tmpfile" }), captureRef(face, { format: "png", result: "tmpfile" })]);
        const [whole, big, icon] = await Promise.all([webp(a, 1000), webp(b, 512), webp(b, 160)]);
        await saveLookPictures(uid, { full: whole, face: big, icon });
        return true;
      } catch {
        return false;
      }
    },
  }));
  if (Platform.OS === "web") return null;
  return (
    <View style={{ position: "absolute", left: 0, top: 60 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View ref={full} collapsable={false} style={{ alignSelf: "flex-start" }}>
        <Character wardrobe={wardrobe} look={look} width={240} still onReady={() => done("full")} />
      </View>
      <View ref={face} collapsable={false} style={{ position: "absolute", width: 172, height: 172, backgroundColor: colors.panel2 }}>
        <CharacterHead wardrobe={wardrobe} look={look} width={172} still onReady={() => done("face")} />
      </View>
    </View>
  );
}
