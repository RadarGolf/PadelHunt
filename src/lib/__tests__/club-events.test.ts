import { describe, expect, it } from "vitest";
import { bestReturner, bookedOn, eventLine, eventPayload, eventProblem, eventSub, money, pence, ukDay, ukIso, ukTime, type EventForm } from "../club-events";

const form: EventForm = { kind: "americano", title: " Friday Americano ", details: "", day: "2027-01-22", from: "19:00", to: "21:00", weekly: true, level: "2-4", adults: true, booking: "link", link: "https://playtomic.com/x", price: "£12", places: "" };

describe("UK times", () => {
  it("reads a time as UK time, winter and summer", () => {
    expect(ukIso("2027-01-22", "19:00")).toBe("2027-01-22T19:00:00.000Z");
    expect(ukIso("2027-07-22", "19:00")).toBe("2027-07-22T18:00:00.000Z");
    expect(ukIso("nope", "19:00")).toBeNull();
  });
  it("goes back to the same day and time", () => {
    const iso = ukIso("2027-07-22", "00:30")!;
    expect([ukDay(iso), ukTime(iso)]).toEqual(["2027-07-22", "00:30"]);
  });
});

describe("prices", () => {
  it("reads pounds", () => {
    expect([pence("£12"), pence("12.50"), pence(""), pence("free"), pence("lots")]).toEqual([1200, 1250, null, 0, "bad"]);
  });
  it("writes pounds", () => {
    expect([money(1200), money(1250), money(0), money(null)]).toEqual(["£12", "£12.50", "free", null]);
  });
});

describe("the event form", () => {
  it("becomes what the database wants", () => {
    const r = eventPayload(form, true);
    expect(r).toMatchObject({ form: { title: "Friday Americano", starts_at: "2027-01-22T19:00:00.000Z", ends_at: "2027-01-22T21:00:00.000Z", price_pence: 1200, places: null, weekly: true, live: true } });
  });
  it("ends the next day when it runs past midnight", () => {
    expect(eventPayload({ ...form, to: "00:30" }, true)).toMatchObject({ form: { ends_at: "2027-01-23T00:30:00.000Z" } });
  });
  it("keeps a list free and asks for places", () => {
    expect(eventPayload({ ...form, booking: "list", places: "16" }, false)).toMatchObject({ form: { booking_url: null, price_pence: null, places: 16, live: false } });
    expect(eventPayload({ ...form, booking: "list" }, true)).toHaveProperty("error");
  });
  it("explains every answer but the good one", () => {
    expect(eventProblem("saved")).toBeNull();
    expect(eventProblem("anything")).toMatch(/Try again/);
  });
});

describe("the words on the dashboard", () => {
  const e = { starts_at: "2027-01-22T19:00:00Z", ends_at: "2027-01-22T21:00:00Z", weekly: true, price_pence: 1200, booking: "link" as const, booking_url: "https://playtomic.com/x" };
  it("says how an event is booked", () => {
    expect(eventLine(e)).toBe("7pm, repeats weekly, £12, booked on Playtomic");
    expect(eventLine({ ...e, weekly: false, booking: "list" })).toBe("7pm, free, PadelHunt list");
    expect(bookedOn("https://www.myclub.co.uk/book")).toBe("myclub.co.uk");
  });
  it("sums it up under the title", () => {
    expect(eventSub({ ...e, booking: "list" })).toBe("Friday 22 January, 7pm to 9pm. Free, on a PadelHunt list.");
  });
});

describe("the event that brings people back", () => {
  const t = (title: string, first_visits: number | null, came_back: number | null) => ({ title, nights: 1, taps: 0, scanned: 20, first_visits, came_back });
  it("goes by share, not by size", () => {
    expect(bestReturner([t("Big", 18, 7), t("Social", 14, 9)])?.title).toBe("Social");
  });
  it("stays quiet with too few people, or on Basic", () => {
    expect(bestReturner([t("Tiny", 2, 2), t("Basic", null, null)])).toBeNull();
  });
});
