import { env } from "./env";
import { supabase } from "./supabase";
import { iconPath } from "./pictures";
import { CANVAS, pickLayers, sizeFor, type Art, type HatType } from "./layers";

export { CANVAS, LAYERS, type Art } from "./layers";

/** The three faces every head is drawn with. */
export const EXPRESSIONS = [
  { key: "neutral", label: "Calm" },
  { key: "focused", label: "Focused" },
  { key: "sad", label: "Gutted" },
] as const;

/**
 * The hunter's character: items, art layers, looks and the coin Shop.
 * The drawing rules match src/lib/wardrobe.ts on the web (Admin previews); keep the two in step.
 * The art loads from the website ("site:" paths) or, for pieces uploaded in Admin > Wardrobe, from the
 * wardrobe bucket, so new pieces need no app update.
 */

export type Slot =
  | "body" | "beard" | "hair" | "top" | "bottoms" | "socks" | "shoes" | "headwear" | "glasses" | "wrist" | "racket";

export const SLOT_LABEL: Record<Slot, string> = {
  body: "Head", beard: "Facial Hair", hair: "Hair", top: "Tops", bottoms: "Bottoms", socks: "Socks", shoes: "Shoes",
  headwear: "Headwear", glasses: "Glasses", wrist: "Wrist", racket: "Rackets",
};

/**
 * Studio tabs. Each one is a single shelf; where it holds two kinds of thing, they follow on from each other.
 * `near` brings the hunter up close, for faces and hair.
 */
export type StudioTab = { key: string; label: string; slots: Slot[]; near?: boolean; colour?: Colour["kind"] };
export const TABS: StudioTab[] = [
  { key: "head", label: "Head", slots: ["body"], near: true, colour: "skin" },
  { key: "hair", label: "Hair", slots: ["hair"], near: true, colour: "hair" },
  { key: "mood", label: "Face", slots: [], near: true, colour: "eye" },
  { key: "beard", label: "Beard", slots: ["beard"], near: true },
  { key: "tops", label: "Tops", slots: ["top"] },
  { key: "bottoms", label: "Bottoms", slots: ["bottoms"] },
  { key: "shoes", label: "Shoes", slots: ["shoes", "socks"] },
  { key: "hats", label: "Hats", slots: ["headwear"], near: true },
  { key: "glasses", label: "Glasses", slots: ["glasses"], near: true },
  { key: "kit", label: "Kit", slots: ["racket", "wrist"] },
];

/** Slots a player can leave empty. Everything else always has something on. */
export const OPTIONAL: Slot[] = ["beard", "headwear", "glasses", "wrist"];

export type Rarity = "common" | "rare" | "epic" | "legendary";

export type Item = {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  slot: Slot;
  /** Set only on items made for one gender (and on heads). */
  gender: "female" | "male" | null;
  /** Which face art a head uses. Never shown to players: heads have no names (Sam, 23 Dec). */
  head: string | null;
  /** Which hair goes under a hat. */
  hat: HatType | null;
  /** Hides whatever is on the wrist. */
  longSleeves: boolean;
  /** Covers all the hair, so no hat goes with it. */
  coversHair: boolean;
  /** exclusive: made for one player and given by staff. Nobody else is sent it. */
  source: "starter" | "shop" | "prize" | "exclusive";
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
  gender: (r.gender as Item["gender"]) ?? null,
  head: (r.head as string | null) ?? null,
  hat: (r.hat_type as HatType | null) ?? null,
  longSleeves: Boolean(r.long_sleeves),
  coversHair: Boolean(r.covers_hair),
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
    supabase.from("items").select("id, slug, name, description, slot, gender, head, hat_type, long_sleeves, covers_hair, source, rarity, price_coins, brand, limited").eq("active", true).order("sort"),
    supabase.rpc("character_art"),
    supabase.from("character_colours").select("kind, code, name, hex").eq("active", true).order("sort"),
    supabase.from("starter_looks").select("name, look").eq("active", true).order("sort"),
    userId ? supabase.from("player_items").select("item_id").eq("user_id", userId) : Promise.resolve({ data: [], error: null }),
    userId
      ? supabase.from("player_looks").select("body_item_id, skin, hair_colour, eye_colour, worn, expression, head_path").eq("user_id", userId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    userId ? supabase.from("wishlist").select("item_id").eq("user_id", userId) : Promise.resolve({ data: [], error: null }),
    userId ? supabase.from("player_details").select("gender").eq("user_id", userId).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  const given = new Set(((must(mine) ?? []) as { item_id: number }[]).map((r) => r.item_id));
  // Staff accounts are sent everyone's exclusive items, so those are left out here too.
  const list = (must(items) ?? []).map((r) => toItem(r as Record<string, unknown>)).filter((i) => i.source !== "exclusive" || given.has(i.id));
  const owned = new Set<number>([...list.filter((i) => i.source === "starter").map((i) => i.id), ...given]);
  const l = must(look) as { body_item_id: number; skin: string; hair_colour: string; eye_colour: string; worn: unknown; expression: string; head_path: string | null } | null;
  return {
    items: list,
    byId: new Map(list.map((i) => [i.id, i])),
    art: (must(art) ?? []) as unknown as Art[],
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

/** The pictures friends see, as WebP: the whole hunter, their face, and the same face small for lists. */
export type LookPictures = { full: ArrayBuffer; face: ArrayBuffer; icon: ArrayBuffer };

/** Uploads them into the player's own folder. */
export async function saveLookPictures(userId: string, p: LookPictures): Promise<void> {
  const stamp = Date.now();
  const full = `${userId}/look-${stamp}.webp`;
  const face = `${userId}/head-${stamp}.webp`;
  const files: [string, ArrayBuffer][] = [[full, p.full], [face, p.face], [iconPath(face), p.icon]];
  const up = await Promise.all(files.map(([path, body]) => supabase.storage.from("avatars").upload(path, body, { contentType: "image/webp", cacheControl: "31536000" })));
  if (up.some((r) => r.error)) throw new Error("Couldn't save your picture.");
  const { error } = await supabase.rpc("set_look_pictures", { full_path: full, head: face });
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

const artRoot = (path: string) => (path.startsWith("site:") ? `${env.siteUrl}/character/v2` : `${env.supabaseUrl}/storage/v1/object/public/wardrobe`);
/** One picture's address, in the size to load. */
export const artUri = (path: string, size: "s" | "m" | "l") =>
  `${artRoot(path)}/${size}/${path.replace(/^site:/, "").split("/").map(encodeURIComponent).join("/")}.webp`;

export type Layer = { key: string; uri: string; left: number; top: number; width: number; height: number };

/**
 * What to draw for a look, back to front, on a canvas `width` points wide. `density` is the screen's pixels
 * per point: it picks how big a file to load. `only` draws one item on its own (Shop cards).
 */
export function layersFor(w: Pick<Wardrobe, "art" | "byId">, look: Look, width: number, density: number, only?: number): Layer[] {
  const body = w.byId.get(look.body);
  const worn = (slot: Slot) => (look.worn[slot] != null ? w.byId.get(look.worn[slot]) : undefined);
  const ids = new Set<number>([look.body, ...Object.values(look.worn).filter((v): v is number => typeof v === "number")]);
  const solo = only != null ? w.byId.get(only) : undefined;
  if (only != null) ids.add(only);
  const picked = pickLayers(w.art, ids, {
    gender: solo?.gender ?? body?.gender ?? "any",
    head: body?.head ?? "",
    skin: look.skin,
    expression: look.expression,
    hair_colour: look.hair_colour,
    eye_colour: look.eye_colour,
    // On its own, hair is shown without a hat and a wristband without sleeves.
    hat: solo ? null : (worn("headwear")?.hat ?? null),
    long_sleeves: solo ? false : (worn("top")?.longSleeves ?? false),
  });
  const k = width / CANVAS.w;
  const size = sizeFor(width * density);
  return (only != null ? picked.filter((a) => a.item_id === only) : picked).map((a) => ({
    key: a.path,
    uri: artUri(a.path, size),
    left: a.x * k,
    top: a.y * k,
    width: a.w * k,
    height: a.h * k,
  }));
}

export type Box = { cx: number; cy: number; size: number };

/** Where a slot's things sit: centre and size as fractions of the canvas width. */
const SLOT_BOX: Record<Slot, Box> = {
  body: { cx: 0.5, cy: 0.92, size: 1.62 },
  beard: { cx: 0.5, cy: 0.44, size: 0.3 },
  hair: { cx: 0.5, cy: 0.42, size: 0.66 },
  top: { cx: 0.5, cy: 0.73, size: 0.66 },
  bottoms: { cx: 0.5, cy: 1.04, size: 0.5 },
  socks: { cx: 0.5, cy: 1.45, size: 0.6 },
  shoes: { cx: 0.5, cy: 1.6, size: 0.58 },
  headwear: { cx: 0.5, cy: 0.23, size: 0.44 },
  glasses: { cx: 0.5, cy: 0.34, size: 0.3 },
  wrist: { cx: 0.24, cy: 0.9, size: 0.26 },
  racket: { cx: 0.18, cy: 1.22, size: 0.56 },
};

/** The square that frames one item, measured from its own pictures, so a cap and a tracksuit both fill it. */
export function boxOf(w: Pick<Wardrobe, "art" | "byId">, look: Look, item: { id: number; slot: Slot }): Box {
  const l = layersFor(w, look, 1, 1, item.id);
  if (!l.length) return SLOT_BOX[item.slot];
  const x0 = Math.min(...l.map((a) => a.left));
  const y0 = Math.min(...l.map((a) => a.top));
  const x1 = Math.max(...l.map((a) => a.left + a.width));
  const y1 = Math.max(...l.map((a) => a.top + a.height));
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, size: Math.max(x1 - x0, y1 - y0) * 1.08 };
}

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

/** Puts an item on a look (try-on), keeping everything else. Hats and hair that's covered take each other off. */
export function wearing(look: Look, item: Item, w: Pick<Wardrobe, "byId" | "starters">): Look {
  if (item.slot === "body") return switchBody(w, look, item);
  const worn = { ...look.worn, [item.slot]: item.id };
  if (item.coversHair) delete worn.headwear;
  if (item.slot === "headwear" && look.worn.hair != null && w.byId.get(look.worn.hair)?.coversHair) {
    const gender = w.byId.get(look.body)?.gender;
    const hair = w.starters.find((st) => w.byId.get(st.look.body)?.gender === gender)?.look.worn.hair;
    if (hair != null) worn.hair = hair;
  }
  return { ...look, worn };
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
  const body = w.items.find((i) => i.slot === "body" && i.gender === item.gender && i.head === w.byId.get(look.body)?.head)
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
