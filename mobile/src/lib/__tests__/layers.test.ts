import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LAYERS, pickLayers, sizeFor, type Art, type HatType, type Traits } from "../layers.ts";
import { faceFor, iconPath } from "../pictures.ts";

const art = (item_id: number | null, layer: string, extra: Partial<Art> = {}): Art => ({ item_id, layer, path: `${item_id}-${layer}`, x: 0, y: 0, w: 1, h: 1, ...extra });
const him: Traits = { gender: "male", head: "round", skin: "brown", expression: "neutral", hair_colour: "black", eye_colour: "blue", hat: null, long_sleeves: false };
const paths = (rows: Art[], ids: number[], t: Partial<Traits> = {}) => pickLayers(rows, new Set(ids), { ...him, ...t }).map((a) => a.path);

test("draws back to front, only what's worn, and what belongs to everyone", () => {
  const rows = [art(3, "top"), art(null, "hand"), art(1, "body"), art(9, "head"), art(2, "beard"), art(4, "topb")];
  assert.deepEqual(paths(rows, [1, 2, 3, 4]), ["4-topb", "1-body", "null-hand", "3-top", "2-beard"]);
});

test("each list on a picture has to match the hunter, and an empty list matches all", () => {
  const rows = [
    art(1, "body", { skins: ["brown"], path: "brown" }),
    art(1, "body", { skins: ["white"], path: "white" }),
    art(2, "beard", { heads: ["average", "oval"], path: "shared" }),
    art(2, "beard", { heads: ["round"], expressions: ["sad"], path: "sad" }),
    art(2, "beard", { heads: ["round"], expressions: ["neutral", "focused"], path: "calm" }),
    art(3, "top", { gender: "female", path: "hers" }),
    art(3, "top", { gender: "male", path: "his" }),
  ];
  assert.deepEqual(paths(rows, [1, 2, 3]), ["brown", "his", "calm"]);
  assert.deepEqual(paths(rows, [1, 2, 3], { head: "oval", expression: "sad", gender: "female" }), ["brown", "hers", "shared"]);
});

test("hair changes under a hat, and sleeves cover the wrist", () => {
  const rows = [art(5, "hairf", { hats: ["none"], path: "loose" }), art(5, "hairf", { hats: ["cap", "beanie"], path: "flat" }), art(5, "hairs", { hats: ["cap"], path: "ears" }), art(6, "wrist", { path: "band" })];
  assert.deepEqual(paths(rows, [5, 6]), ["band", "loose"]);
  assert.deepEqual(paths(rows, [5, 6], { hat: "beanie" }), ["band", "flat"]);
  assert.deepEqual(paths(rows, [5, 6], { hat: "cap", long_sleeves: true }), ["flat", "ears"]);
});

test("loads a file big enough for the screen", () => {
  assert.deepEqual([162, 450, 720, 1447].map(sizeFor), ["s", "s", "m", "l"]);
  assert.equal(iconPath("https://x/head-1.webp"), "https://x/head-1-icon.webp");
  assert.equal(faceFor("a/head-1.webp", 144), "a/head-1-icon.webp");
  assert.equal(faceFor("a/head-1.webp", 504), "a/head-1.webp");
  assert.equal(faceFor("a/head-old.png", 144), "a/head-old.png");
});

/* ---------- the real kit ---------- */

type Row = Art & { item: string | null };
const kit = JSON.parse(readFileSync(new URL("../../../../scripts/character-art.json", import.meta.url), "utf8")) as Row[];
const items = [...new Set(kit.flatMap((r) => (r.item ? [r.item] : [])))];
const id = (slug: string) => items.indexOf(slug) + 1;
const rows: Art[] = kit.map((r) => ({ ...r, item_id: r.item ? id(r.item) : null }));

test("every hunter has exactly the pictures they need, whatever they mix", () => {
  const all = {
    head: ["average", "round", "chiseled", "thin", "oval"],
    skin: ["white", "tanned", "brown", "black"],
    expression: ["neutral", "focused", "sad"],
    hair_colour: ["brown", "black", "blonde", "ginger", "grey"],
    eye_colour: ["dark-brown", "green", "blue"],
    hat: [null, "cap", "beanie", "brim"] as (HatType | null)[],
  };
  let looks = 0;
  for (const gender of ["male", "female"]) {
    const mine = rows.filter((r) => !r.gender || r.gender === "any" || r.gender === gender);
    const slugs = items.filter((i) => mine.some((r) => r.item_id === id(i)));
    const clothes = slugs.filter((i) => !/^(head|hair|beard)-/.test(i));
    const once = (list: Art[], layers: string[], why: string) => {
      const got = list.map((a) => a.layer);
      for (const l of layers) assert.equal(got.filter((g) => g === l).length, 1, `${why}: ${l}`);
      assert.equal(new Set(got).size, got.length, `${why}: a layer drawn twice (${got})`);
    };
    for (const i of clothes) {
      const list = pickLayers(mine.filter((r) => r.item_id === id(i)), new Set([id(i)]), { ...him, gender });
      assert.ok(list.length >= 1, i);
      once(list, [], i);
    }
    const hairs = slugs.filter((i) => i.startsWith("hair-"));
    const beards = gender === "male" ? slugs.filter((i) => i.startsWith("beard-")) : [];
    for (const head of all.head)
      for (const expression of all.expression)
        for (const hair_colour of all.hair_colour) {
          const face = mine.filter((r) => /^(brow|beard|hairf|hairb|hairs)$/.test(r.layer));
          for (const hat of all.hat)
            for (const hair of hairs) {
              const covered = hair.includes("hijab");
              if (covered && hat) continue;
              const t = { ...him, gender, head, expression, hair_colour, hat };
              const list = pickLayers(face, new Set([id(hair)]), t);
              once(list, ["brow", "hairf"], `${gender} ${hair} ${hat}`);
              // Only a cap shows hair by the ears, and a buzz cut has none.
              assert.equal(list.some((a) => a.layer === "hairs"), hat === "cap" && hair !== "hair-buzz-cut", `${hair} ${hat}`);
              looks++;
            }
          for (const beard of beards) once(pickLayers(face, new Set([id(beard)]), { ...him, head, expression, hair_colour }).filter((a) => a.layer === "beard"), ["beard"], beard);
        }
    const skin = mine.filter((r) => /^(body|eye|hand)$/.test(r.layer));
    for (const head of all.head)
      for (const s of all.skin)
        for (const expression of all.expression)
          for (const eye_colour of all.eye_colour)
            once(pickLayers(skin, new Set([id(`head-${head}-${gender}`)]), { ...him, gender, head, skin: s, expression, eye_colour }), ["body", "eye", "hand"], `${gender} ${head} ${s}`);
  }
  assert.equal(looks, 75 * (5 * 4) + 75 * (5 * 4 + 4));
});

test("every picture in the kit has a known layer and its three files", () => {
  for (const r of kit) {
    assert.ok((LAYERS as readonly string[]).includes(r.layer), r.layer);
    for (const size of ["s", "m", "l"]) assert.ok(readFileSync(new URL(`../../../../public/character/v2/${size}/${r.path.slice(5)}.webp`, import.meta.url)).length > 40);
  }
});
