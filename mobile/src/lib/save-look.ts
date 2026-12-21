import type { RefObject } from "react";
import type { HostInstance } from "react-native";
import { Platform } from "react-native";
import { captureRef } from "react-native-view-shot";
import { saveLook, saveLookPictures, type Look } from "./character";

function toBytes(b64: string): ArrayBuffer {
  const bin = globalThis.atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/**
 * Saves a look, then snapshots the drawn hunter (full body and head) as the pictures friends see in lists.
 * Returns a note when the look saved but the picture didn't. The web preview can't take snapshots.
 */
export async function saveLookWithPictures(
  uid: string,
  look: Look,
  fullRef: RefObject<HostInstance | null>,
  headRef: RefObject<HostInstance | null>,
): Promise<string | null> {
  await saveLook(look);
  if (Platform.OS === "web") return null;
  try {
    const full = await captureRef(fullRef, { format: "png", result: "base64" });
    const head = await captureRef(headRef, { format: "png", result: "base64", width: 256, height: 256 });
    await saveLookPictures(uid, toBytes(full), toBytes(head));
    return null;
  } catch {
    return "Look saved. Your picture will update next time you save.";
  }
}
