import { describe, expect, it } from "vitest";
import { coinsToPence, itemSlug, packPence, pickLayers, pounds, titleCase, type ArtRow } from "../wardrobe";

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

describe("pickLayers", () => {
  const row = (r: Partial<ArtRow>): ArtRow => ({ item_id: 1, build: "any", layer: "top", variant: "", part: "flat", tone: "", path: "x", ...r });
  it("orders back to front and picks the skin tone", () => {
    const art = [
      row({ item_id: 2, layer: "glas", path: "glas" }),
      row({ item_id: 1, layer: "body", build: "athletic", tone: "sand", path: "body-sand" }),
      row({ item_id: 1, layer: "body", build: "athletic", tone: "ebony", path: "body-ebony" }),
      row({ item_id: 3, layer: "hairb", path: "back" }),
    ];
    expect(pickLayers(art, { build: "athletic", tone: "ebony" }).map((a) => a.path)).toEqual(["back", "body-ebony", "glas"]);
  });
  it("skips the other build and uses tucked hair under a hat", () => {
    const art = [
      row({ item_id: 4, layer: "top", build: "broad", path: "broad-top" }),
      row({ item_id: 5, layer: "hairf", path: "hair" }),
      row({ item_id: 5, layer: "hairf", variant: "under_hat", path: "tucked" }),
    ];
    expect(pickLayers(art, { build: "athletic", tone: "", hat: true }).map((a) => a.path)).toEqual(["tucked"]);
    expect(pickLayers(art, { build: "athletic", tone: "" }).map((a) => a.path)).toEqual(["hair"]);
  });
  it("uses the expression's face part when there is one", () => {
    const art = [row({ layer: "mouth", variant: "neutral", path: "n" }), row({ layer: "mouth", variant: "happy", path: "h" })];
    expect(pickLayers(art, { build: "athletic", tone: "", expression: "happy" }).map((a) => a.path)).toEqual(["h"]);
    expect(pickLayers(art, { build: "athletic", tone: "", expression: "shocked" }).map((a) => a.path)).toEqual(["n"]);
  });
});
