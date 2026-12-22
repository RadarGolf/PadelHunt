import { env } from "./env";
import { supabase } from "./supabase";
import { STAND_IN_ART } from "./character-art";
import { pickLayers, type Art } from "./layers";

export { LAYERS, type Art } from "./layers";

/** Expressions every face part and beard is drawn in (the mouth follows the expression). */
export const EXPRESSIONS = [
  { key: "neutral", label: "Calm" },
  { key: "happy", label: "Happy" },
  { key: "cheeky", label: "Cheeky" },
  { key: "focused", label: "Focused" },
  { key: "celebrating", label: "Winning" },
  { key: "shocked", label: "Shocked" },
] as const;

/**
 * The hunter's character: items, art layers, looks and the coin Shop.
 * The drawing rules match src/lib/wardrobe.ts on the web (Admin previews); keep the two in step.
 * Today's art is the approved Flora kit bundled in the app ("app:" paths). Finished art is uploaded in
 * Admin > Wardrobe and loads from the wardrobe bucket with no app update.
 */

export type Slot =
  | "body" | "eyes" | "brows" | "nose" | "mouth" | "mark" | "beard" | "hair"
  | "top" | "bottoms" | "socks" | "shoes" | "headwear" | "glasses" | "wrist" | "racket";

export const SLOT_LABEL: Record<Slot, string> = {
  body: "Body", eyes: "Eyes", brows: "Brows", nose: "Nose", mouth: "Mouth", mark: "Face Mark",
  beard: "Facial Hair", hair: "Hair", top: "Tops", bottoms: "Bottoms", socks: "Socks", shoes: "Shoes",
  headwear: "Headwear", glasses: "Glasses", wrist: "Wrist", racket: "Rackets",
};

/**
 * Studio tabs. Each one is a single shelf; where it holds two kinds of thing, they follow on from each other.
 * `near` brings the hunter up close, for faces and hair.
 */
export type StudioTab = { key: string; label: string; slots: Slot[]; near?: boolean; colour?: Colour["kind"] };
export const TABS: StudioTab[] = [
  { key: "hair", label: "Hair", slots: ["hair"], near: true, colour: "hair" },
  { key: "mood", label: "Face", slots: [], near: true },
  { key: "eyes", label: "Eyes", slots: ["eyes", "brows"], near: true, colour: "eye" },
  { key: "nose", label: "Nose and freckles", slots: ["nose", "mark"], near: true },
  { key: "beard", label: "Beard", slots: ["beard"], near: true },
  { key: "body", label: "Body", slots: ["body"], colour: "skin" },
  { key: "tops", label: "Tops", slots: ["top"] },
  { key: "bottoms", label: "Bottoms", slots: ["bottoms"] },
  { key: "shoes", label: "Shoes", slots: ["shoes", "socks"] },
  { key: "hats", label: "Hats", slots: ["headwear"], near: true },
  { key: "glasses", label: "Glasses", slots: ["glasses"], near: true },
  { key: "kit", label: "Kit", slots: ["racket", "wrist"] },
];

/** Slots a player can leave empty. Everything else always has something on. */
export const OPTIONAL: Slot[] = ["mark", "beard", "headwear", "glasses", "wrist"];

export type Rarity = "common" | "rare" | "epic" | "legendary";

export type Item = {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  slot: Slot;
  build: string | null;
  /** Set only on items made for one gender (and on bodies). */
  gender: "female" | "male" | null;
  source: "starter" | "shop" | "prize";
  rarity: Rarity;
  price: number | null;
  brand: string | null;
  limited: boolean;
};

export type Colour = { kind: "skin" | "hair" | "eye"; code: string; name: string; hex: string };

export type Look = {
  body: number;
  skin: string;
  hair_colour: string;
  eye_colour: string;
  worn: Partial<Record<Slot, number>>;
  expression: string;
};

export type Wardrobe = {
  items: Item[];
  byId: Map<number, Item>;
  art: Art[];
  colours: Colour[];
  owned: Set<number>;
  wishlist: Set<number>;
  look: Look | null;
  headPath: string | null;
  starters: { name: string; look: Look }[];
  /** From account set-up: a new hunter starts on this gender's body. */
  gender: "female" | "male" | "unsaid" | null;
};

function must<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

const toItem = (r: Record<string, unknown>): Item => ({
  id: r.id as number,
  slug: r.slug as string,
  name: r.name as string,
  description: (r.description as string | null) ?? null,
  slot: r.slot as Slot,
  build: (r.build as string | null) ?? null,
  gender: (r.gender as Item["gender"]) ?? null,
  source: r.source as Item["source"],
  rarity: r.rarity as Rarity,
  price: (r.price_coins as number | null) ?? null,
  brand: (r.brand as string | null) ?? null,
  limited: Boolean(r.limited),
});

const toLook = (j: Record<string, unknown>): Look => ({
  body: Number(j.body),
  skin: String(j.skin),
  hair_colour: String(j.hair_colour),
  eye_colour: String(j.eye_colour),
  worn: (j.worn ?? {}) as Look["worn"],
  expression: String(j.expression ?? "neutral"),
});

/** Everything the studio needs in one go. A signed-out visitor gets the free kit and no look. */
export async function getWardrobe(userId: string | null): Promise<Wardrobe> {
  const [items, art, colours, starters, mine, look, wish, details] = await Promise.all([
    supabase.from("items").select("id, slug, name, description, slot, build, gender, source, rarity, price_coins, brand, limited").eq("active", true).order("sort"),
    supabase.from("item_art").select("item_id, build, gender, layer, variant, part, tone, path, opacity"),
    supabase.from("character_colours").select("kind, code, name, hex").eq("active", true).order("sort"),
    supabase.from("starter_looks").select("name, look").eq("active", true).order("sort"),
    userId ? supabase.from("player_items").select("item_id").eq("user_id", userId) : Promise.resolve({ data: [], error: null }),
    userId
      ? supabase.from("player_looks").select("body_item_id, skin, hair_colour, eye_colour, worn, expression, head_path").eq("user_id", userId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    userId ? supabase.from("wishlist").select("item_id").eq("user_id", userId) : Promise.resolve({ data: [], error: null }),
    userId ? supabase.from("player_details").select("gender").eq("user_id", userId).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  const list = (must(items) ?? []).map((r) => toItem(r as Record<string, unknown>));
  const owned = new Set<number>([
    ...list.filter((i) => i.source === "starter").map((i) => i.id),
    ...((must(mine) ?? []) as { item_id: number }[]).map((r) => r.item_id),
  ]);
  const l = must(look) as { body_item_id: number; skin: string; hair_colour: string; eye_colour: string; worn: unknown; expression: string; head_path: string | null } | null;
  return {
    items: list,
    byId: new Map(list.map((i) => [i.id, i])),
    art: (must(art) ?? []) as Art[],
    colours: (must(colours) ?? []) as Colour[],
    owned,
    wishlist: new Set(((must(wish) ?? []) as { item_id: number }[]).map((r) => r.item_id)),
    look: l ? toLook({ ...l, body: l.body_item_id }) : null,
    headPath: l?.head_path ?? null,
    gender: ((details.data as { gender: string | null } | null)?.gender ?? null) as Wardrobe["gender"],
    starters: ((must(starters) ?? []) as { name: string; look: Record<string, unknown> }[]).map((s) => ({ name: s.name, look: toLook(s.look) })),
  };
}

/** The look a player starts from before saving one: the first starter look. */
export const defaultLook = (w: Wardrobe): Look | null =>
  w.look ??
  w.starters.find((st) => w.byId.get(st.look.body)?.gender === w.gender)?.look ??
  w.starters[0]?.look ??
  null;

/** Starter looks for the player's gender first (first-run picker). */
export const startersFor = (w: Wardrobe) =>
  [...w.starters].sort(
    (a, b) => Number(w.byId.get(b.look.body)?.gender === w.gender) - Number(w.byId.get(a.look.body)?.gender === w.gender),
  );

export async function saveGender(userId: string, gender: "female" | "male" | "unsaid"): Promise<void> {
  const { error } = await supabase.from("player_details").upsert({ user_id: userId, gender, updated_at: new Date().toISOString() });
  if (error) throw new Error("Couldn't save. Try again.");
}

export async function saveLook(look: Look): Promise<void> {
  const { error } = await supabase.rpc("save_look", { look: look as never });
  if (error) throw new Error(error.message.includes("own") ? "You don't own one of those items yet." : "Couldn't save your look. Try again.");
}

/** Uploads the full-body and head pictures (PNG data from view-shot) into the player's own folder. */
export async function saveLookPictures(userId: string, full: ArrayBuffer, head: ArrayBuffer): Promise<void> {
  const stamp = Date.now();
  const fullPath = `${userId}/look-${stamp}.png`;
  const headPath = `${userId}/head-${stamp}.png`;
  const a = await supabase.storage.from("avatars").upload(fullPath, full, { contentType: "image/png" });
  const b = await supabase.storage.from("avatars").upload(headPath, head, { contentType: "image/png" });
  if (a.error || b.error) throw new Error("Couldn't save your picture.");
  const { error } = await supabase.rpc("set_look_pictures", { full_path: fullPath, head: headPath });
  if (error) throw new Error("Couldn't save your picture.");
}

export const avatarUri = (path: string) =>
  `${env.supabaseUrl}/storage/v1/object/public/avatars/${path.split("/").map(encodeURIComponent).join("/")}`;

/** Head pictures for leaderboards, the feed and friends, keyed by handle. */
export async function getHeads(handles: string[]): Promise<Map<string, string>> {
  const clean = [...new Set(handles.filter(Boolean))].slice(0, 200);
  if (!clean.length) return new Map();
  const { data, error } = await supabase.rpc("player_heads", { handles: clean });
  if (error) return new Map();
  return new Map((data ?? []).map((r) => [r.handle, avatarUri(r.head_path)]));
}

export async function setWish(itemId: number, on: boolean, userId: string): Promise<void> {
  const r = on
    ? await supabase.from("wishlist").insert({ user_id: userId, item_id: itemId })
    : await supabase.from("wishlist").delete().eq("user_id", userId).eq("item_id", itemId);
  if (r.error && r.error.code !== "23505") throw new Error("Couldn't update your wishlist.");
}

/* ---------- drawing ---------- */

/** What to draw for a look: image sources plus a tint for white "fill" parts. */
export function layersFor(w: Pick<Wardrobe, "art" | "byId" | "colours">, look: Look, only?: number) {
  const body = w.byId.get(look.body);
  // `only` draws one item on its own (Shop cards), in the look's colours and build.
  const ids = only != null ? new Set([only]) : new Set<number>([look.body, ...Object.values(look.worn).filter((v): v is number => typeof v === "number")]);
  const colour = (kind: Colour["kind"], code: string) => w.colours.find((c) => c.kind === kind && c.code === code)?.hex;
  const skin = colour("skin", look.skin);
  const hair = colour("hair", look.hair_colour);
  const eye = colour("eye", look.eye_colour);
  return pickLayers(w.art, ids, { build: body?.build ?? "athletic", gender: body?.gender ?? "any", tone: look.skin, expression: look.expression, hat: Boolean(look.worn.headwear) })
    .map((a) => {
      const source = a.path.startsWith("app:")
        ? STAND_IN_ART[a.path.slice(4)]
        : { uri: `${env.supabaseUrl}/storage/v1/object/public/wardrobe/${a.path.split("/").map(encodeURIComponent).join("/")}` };
      let tint: string | undefined;
      if (a.part === "fill") {
        if (["body", "hand", "nose"].includes(a.layer)) tint = skin;
        else if (["hairf", "hairb", "beard", "brow"].includes(a.layer)) tint = hair;
        else if (a.layer === "eye") tint = eye;
      }
      return { key: `${a.item_id}-${a.layer}-${a.part}`, source, tint, opacity: a.opacity ?? 1 };
    })
    .filter((l) => l.source != null);
}

/**
 * Where each kind of item sits on the shared canvas, for showing an item on its own: centre and size as
 * fractions of the canvas width (measured from the Flora kit; the finished kit keeps the same grid).
 */
export const SLOT_BOX: Record<Slot, { cx: number; cy: number; size: number }> = {
  body: { cx: 0.54, cy: 0.9, size: 1.75 },
  eyes: { cx: 0.55, cy: 0.27, size: 0.32 },
  brows: { cx: 0.55, cy: 0.22, size: 0.32 },
  nose: { cx: 0.57, cy: 0.28, size: 0.22 },
  mouth: { cx: 0.55, cy: 0.37, size: 0.22 },
  mark: { cx: 0.55, cy: 0.3, size: 0.4 },
  beard: { cx: 0.54, cy: 0.35, size: 0.4 },
  hair: { cx: 0.5, cy: 0.29, size: 0.6 },
  top: { cx: 0.5, cy: 0.73, size: 0.68 },
  bottoms: { cx: 0.52, cy: 0.97, size: 0.5 },
  socks: { cx: 0.52, cy: 1.53, size: 0.86 },
  shoes: { cx: 0.53, cy: 1.64, size: 0.86 },
  headwear: { cx: 0.56, cy: 0.23, size: 0.46 },
  glasses: { cx: 0.52, cy: 0.33, size: 0.46 },
  wrist: { cx: 0.24, cy: 0.88, size: 0.22 },
  racket: { cx: 0.28, cy: 1.16, size: 0.62 },
};

/** Whether an item can go on a body: items made for one gender only go on that gender's bodies. */
export const fits = (w: Pick<Wardrobe, "byId">, item: Item, bodyId: number) =>
  !item.gender || item.gender === w.byId.get(bodyId)?.gender;

/**
 * Changes the body. Switching gender takes off anything made only for the other gender and puts that
 * slot back to the new gender's base look (the first starter look on such a body); colours stay.
 */
export function switchBody(w: Pick<Wardrobe, "byId" | "starters">, look: Look, body: Item): Look {
  const to = body.gender;
  if (!to || w.byId.get(look.body)?.gender === to) return { ...look, body: body.id };
  const base = w.starters.find((st) => w.byId.get(st.look.body)?.gender === to)?.look;
  const worn: Look["worn"] = {};
  for (const [slot, id] of Object.entries(look.worn) as [Slot, number][]) {
    const it = w.byId.get(id);
    if (it && (!it.gender || it.gender === to)) worn[slot] = id;
    else if (base?.worn[slot] != null) worn[slot] = base.worn[slot];
  }
  return { ...look, body: body.id, worn };
}

/** Puts an item on a look (try-on), keeping everything else. */
export function wearing(look: Look, item: Item, w?: Pick<Wardrobe, "byId" | "starters">): Look {
  if (item.slot === "body") return w ? switchBody(w, look, item) : { ...look, body: item.id };
  return { ...look, worn: { ...look.worn, [item.slot]: item.id } };
}

/** Puts several items on at once, such as a brand's whole look. */
export const dressedIn = (w: Pick<Wardrobe, "byId" | "starters">, look: Look, ids: number[]): Look =>
  ids.reduce((l, id) => {
    const item = w.byId.get(id);
    return item && fits(w, item, l.body) ? wearing(l, item, w) : l;
  }, look);

/** For trying on an item made for the other gender: the look on a body that fits it. */
export function lookFor(w: Pick<Wardrobe, "byId" | "starters" | "items">, look: Look, item: Item): Look {
  if (item.slot === "body" || !item.gender || fits(w, item, look.body)) return look;
  const body = w.items.find((i) => i.slot === "body" && i.gender === item.gender && i.build === w.byId.get(look.body)?.build)
    ?? w.items.find((i) => i.slot === "body" && i.gender === item.gender);
  return body ? switchBody(w, look, body) : look;
}

/* ---------- the Shop ---------- */

export type ShopItem = {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  slot: Slot;
  rarity: Rarity;
  price: number;
  brand: string | null;
  limited: boolean;
  until: string | null;
  stock_left: number | null;
};

export type CoinProduct = { product_id: string; kind: "pack" | "item"; coins: number; discount_pct: number | null; label: string | null };

export type ShopBrand = { slug: string; name: string; headline: string | null; about: string | null; colour: string };

export type ShopState = {
  can_shop: boolean;
  enabled: boolean;
  pence_per_100: number;
  items: ShopItem[];
  featured: { item_id: number; headline: string | null; ends_at: string | null }[];
  products: CoinProduct[];
  brands: ShopBrand[];
};

export async function getShop(): Promise<ShopState> {
  const { data, error } = await supabase.rpc("shop_state");
  if (error) throw new Error("Couldn't open the Shop.");
  const shop = data as unknown as ShopState;
  return { ...shop, brands: shop.brands ?? [] };
}

export type BuyStatus = "bought" | "already_owned" | "not_pro" | "not_enough_coins" | "sold_out" | "unavailable";

export async function buyItem(itemId: number): Promise<BuyStatus> {
  const { data, error } = await supabase.rpc("buy_item", { target_item: itemId });
  if (error) throw new Error("Couldn't buy it. You haven't been charged.");
  return ((data as { result?: string } | null)?.result ?? "unavailable") as BuyStatus;
}

/** "£4.50" from pence. */
export const pounds = (pence: number) => {
  const v = pence / 100;
  return `£${Number.isInteger(v) ? v : v.toFixed(2)}`;
};
export const coinsToPence = (coins: number, per100: number) => Math.round((coins * per100) / 100);
export const packPence = (coins: number, per100: number, pct: number | null) =>
  Math.round(coinsToPence(coins, per100) * (1 - Math.min(Math.max(pct ?? 0, 0), 90) / 100));

export async function getCoins(userId: string): Promise<number> {
  const { data } = await supabase.from("player_progress").select("coins").eq("user_id", userId).maybeSingle();
  return data?.coins ?? 0;
}

/** After a store purchase: waits (up to ~30 s) for the webhook to credit the coins. */
export async function waitForCoins(userId: string, atLeast: number): Promise<number> {
  for (let i = 0; i < 15; i++) {
    const c = await getCoins(userId);
    if (c >= atLeast) return c;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("Your coins are on their way. They can take a minute to arrive.");
}

/** Where a prize item comes from: the quests and levels that hand it out (shown on the item page). */
export async function getPrizeSources(itemId: number): Promise<string[]> {
  const [q, l] = await Promise.all([
    supabase.from("quests").select("title").eq("prize_item_id", itemId).eq("published", true),
    supabase.from("level_items").select("level").eq("item_id", itemId),
  ]);
  return [...(l.data ?? []).map((r) => `Reach Level ${r.level}`), ...(q.data ?? []).map((r) => `Finish ${r.title}`)];
}

/** Every prize item and how it's won, for the studio: a tag for its tile and words for the button. */
export async function getPrizeTags(): Promise<Map<number, { tag: string; how: string }>> {
  const [q, l] = await Promise.all([
    supabase.from("quests").select("title, prize_item_id").not("prize_item_id", "is", null).eq("published", true),
    supabase.from("level_items").select("level, item_id"),
  ]);
  const out = new Map<number, { tag: string; how: string }>();
  for (const r of q.data ?? []) if (r.prize_item_id != null) out.set(r.prize_item_id, { tag: "Quest", how: `Finish ${r.title} to win it` });
  for (const r of l.data ?? []) out.set(r.item_id, { tag: `Level ${r.level}`, how: `Win it at Level ${r.level}` });
  return out;
}

/** Level -> the items it gives, for the level road. */
export async function getLevelItems(): Promise<Map<number, number[]>> {
  const { data } = await supabase.from("level_items").select("level, item_id");
  const out = new Map<number, number[]>();
  for (const r of data ?? []) out.set(r.level, [...(out.get(r.level) ?? []), r.item_id]);
  return out;
}

/** Quest id -> its prize item (name), for the Quests tab. */
export async function getQuestPrizeItems(): Promise<Map<number, { id: number; name: string }>> {
  const { data } = await supabase.from("quests").select("id, prize_item_id, items:prize_item_id (id, name)").not("prize_item_id", "is", null);
  const out = new Map<number, { id: number; name: string }>();
  for (const r of (data ?? []) as unknown as { id: number; items: { id: number; name: string } | null }[]) {
    if (r.items) out.set(r.id, r.items);
  }
  return out;
}
