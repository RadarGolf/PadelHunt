import { describe, expect, it } from "vitest";
import { BUNDLE_CODE, artUrl, bundleCode, coinsToPence, itemSlug, missingArt, packPence, pickLayers, pounds, titleCase, type ArtRow, type Traits } from "../wardrobe";

describe("titleCase", () => {
  it("capitalises every word", () => {
    expect(titleCase("sport shades")).toBe("Sport Shades");
    expect(titleCase("  night   jersey ")).toBe("Night Jersey");
  });
  it("keeps small joining words small, but not first", () => {
    expect(titleCase("king of the court")).toBe("King of the Court");
    expect(titleCase("the visor")).toBe("The Visor");
  });
});

describe("itemSlug", () => {
  it("joins slot and name", () => expect(itemSlug("Sport Shades!", "glasses")).toBe("glasses-sport-shades"));
});

describe("coin prices", () => {
  it("300 coins are £1.50 at 50p per 100", () => expect(coinsToPence(300, 50)).toBe(150));
  it("packs take their discount off", () => {
    expect(packPence(1000, 50, 10)).toBe(450);
    expect(packPence(10000, 50, 10)).toBe(4500);
    expect(packPence(1000, 50, null)).toBe(500);
  });
  it("formats pounds", () => {
    expect(pounds(450)).toBe("£4.50");
    expect(pounds(1000)).toBe("£10");
  });
});

const row = (r: Partial<ArtRow>): ArtRow => ({
  item_id: 1, layer: "top", gender: "any", heads: [], skins: [], expressions: [], hair_colours: [], eye_colours: [], hats: [],
  path: "x", x: 0, y: 0, w: 1, h: 1, ...r,
});
const her: Traits = { gender: "female", head: "round", skin: "brown", expression: "neutral", hair_colour: "black", eye_colour: "blue", hat: null, long_sleeves: false };

describe("pickLayers", () => {
  const paths = (art: ArtRow[], ids: number[], t: Partial<Traits> = {}) => pickLayers(art, new Set(ids), { ...her, ...t }).map((a) => a.path);
  it("orders back to front, with what belongs to everyone", () => {
    const art = [row({ path: "top" }), row({ item_id: null, layer: "hand", path: "hand" }), row({ item_id: 2, layer: "headb", path: "brim" }), row({ item_id: 9, path: "not worn" })];
    expect(paths(art, [1, 2])).toEqual(["brim", "hand", "top"]);
  });
  it("matches every list on a picture", () => {
    const art = [row({ skins: ["brown"], path: "a" }), row({ skins: ["white"], path: "b" }), row({ heads: ["thin", "round"], path: "c" }), row({ gender: "male", path: "d" })];
    expect(paths(art, [1])).toEqual(["a", "c"]);
  });
  it("swaps hair under a hat and hides the wrist under long sleeves", () => {
    const art = [row({ layer: "hairf", hats: ["none"], path: "loose" }), row({ layer: "hairf", hats: ["cap"], path: "flat" }), row({ layer: "wrist", path: "band" })];
    expect(paths(art, [1])).toEqual(["band", "loose"]);
    expect(paths(art, [1], { hat: "cap", long_sleeves: true })).toEqual(["flat"]);
  });
  it("finds the right address for each size", () => {
    expect(artUrl("site:top_tee.ab12", "https://db")).toBe("/character/v2/s/top_tee.ab12.webp");
    expect(artUrl("top-tee/top-1", "https://db", "m")).toBe("https://db/storage/v1/object/public/wardrobe/m/top-tee/top-1.webp");
  });
});

describe("missingArt", () => {
  const all = { heads: ["round", "thin"], skins: ["white", "black"], hair_colours: ["brown", "grey"], eye_colours: ["blue"] };
  it("asks for both genders unless it's made for one", () => {
    const tee = { slot: "top", gender: null };
    expect(missingArt(tee, [], all)).toEqual(["the top layer"]);
    expect(missingArt(tee, [row({ gender: "female" })], all)).toEqual(["male"]);
    expect(missingArt({ slot: "top", gender: "female" }, [row({ gender: "female" })], all)).toEqual([]);
    expect(missingArt({ slot: "glasses", gender: null }, [row({ layer: "glas" })], all)).toEqual([]);
  });
  it("finds the gaps in lists the pictures use", () => {
    const beard = [row({ layer: "beard", heads: ["round"], hair_colours: ["brown", "grey"] }), row({ layer: "beard", heads: ["thin"], hair_colours: ["grey"] })];
    expect(missingArt({ slot: "beard", gender: "male" }, beard, all)).toEqual(["male, thin head, brown hair"]);
  });
  it("needs men's hair under every kind of hat, and women's only without one", () => {
    const hair = [row({ layer: "hairf", hats: ["none"] })];
    expect(missingArt({ slot: "hair", gender: "male" }, hair, all)).toHaveLength(3);
    expect(missingArt({ slot: "hair", gender: "female" }, hair, all)).toEqual([]);
  });
});

describe("bundleCode", () => {
  it("tidies what staff type into a code", () => {
    expect(bundleCode(" star 01 ")).toBe("STAR-01");
    expect(bundleCode("")).toBe("");
  });
  it("only allows letters, numbers and dashes", () => {
    expect(BUNDLE_CODE.test(bundleCode("star_01"))).toBe(true);
    expect(BUNDLE_CODE.test(bundleCode("st*r"))).toBe(false);
  });
});
