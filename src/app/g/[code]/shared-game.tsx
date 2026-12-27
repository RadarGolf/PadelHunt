"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { siteOf } from "@/lib/game-link";
import { countLink, tellHost } from "./actions";

type Told = "interested" | "booked";
type Props = {
  code: string;
  when: string;
  where: string;
  spots: string;
  full: boolean;
  bookingUrl: string | null;
  photo: string;
  coin: string;
};

/** Browser storage can be switched off. The page still works, it just forgets. */
const saved = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};

/** One random id per game on this phone, so the same person isn't added to a game twice. */
function deviceFor(code: string) {
  const key = `ph_guest_${code}`;
  const id = saved.get(key) ?? crypto.randomUUID();
  saved.set(key, id);
  return id;
}

const never = () => () => {};

export function SharedGame({ code, when, where, spots, full, bookingUrl, photo, coin }: Props) {
  const before = useSyncExternalStore(never, () => saved.get(`ph_told_${code}`) as Told | null, () => null);
  const [now, setNow] = useState<Told | null>(null);
  const [back, setBack] = useState(false);
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [noApp, setNoApp] = useState(false);
  const [sending, start] = useTransition();
  const field = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const counted = useRef(false);
  const told = now ?? before;
  const site = siteOf(bookingUrl);

  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    void countLink(code, false).catch(() => {});
  }, [code]);

  useEffect(() => {
    if (now) {
      window.scrollTo(0, 0);
      heading.current?.focus();
    }
  }, [now]);

  const tell = (as: Told) => {
    if (!told && name.trim().length < 2) {
      setProblem("Add your first name.");
      field.current?.focus();
      return;
    }
    setProblem(null);
    start(async () => {
      const wrong = await tellHost({ code, name, device: deviceFor(code), booked: as === "booked" }).catch(() => "That didn’t send. Try again.");
      if (wrong) return setProblem(wrong);
      saved.set(`ph_told_${code}`, as);
      setBack(false);
      setNow(as);
    });
  };

  const openApp = () => {
    // Nothing happens on a phone without the app, so say so if we're still here in a moment.
    window.location.href = `padelhunt://g/${code}`;
    setTimeout(() => document.visibilityState === "visible" && setNoApp(true), 1500);
  };

  if (told && !back)
    return (
      <main className="game-page">
        <div className="game-glow" aria-hidden />
        <p className="game-mark">PADELHUNT</p>
        {/* eslint-disable-next-line @next/next/no-img-element -- already sized, with a plain coin if this place has none yet */}
        <img className="game-coin" src={coin} alt="" onError={(e) => !e.currentTarget.src.endsWith("/coins/blank.webp") && (e.currentTarget.src = "/coins/blank.webp")} />
        <h1 ref={heading} tabIndex={-1} className="game-centre game-list-title">
          You’re on the list
        </h1>
        <p className="game-centre game-soft">We’ve told the host. They’ll confirm your spot.</p>
        <section className="game-card game-centre game-get">
          <h2>Playing? Bag the club</h2>
          <p className="game-soft">PadelHunt gives you a coin for every club you play at. It’s free.</p>
          <a className="game-main" href="/waitlist">
            Get the app
          </a>
        </section>
        <button className="game-dark" onClick={() => setBack(true)}>
          Back to the game
        </button>
      </main>
    );

  return (
    <main className="game-page">
      <div className="game-photo" style={{ backgroundImage: `linear-gradient(rgba(5,4,4,.6), rgba(5,4,4,.15) 35%, #050404 97%), url(${JSON.stringify(photo)})` }} aria-hidden />
      <p className="game-mark">PADELHUNT</p>
      <header className="game-title">
        <h1>{when}</h1>
        <p className="game-where">{where}</p>
        <p className="game-soft">{spots}</p>
      </header>
      {bookingUrl && site && !full && told !== "booked" && (
        <div className="game-book">
          <a className="game-main" href={bookingUrl} target="_blank" rel="noopener noreferrer" onClick={() => void countLink(code, true).catch(() => {})}>
            Book your spot
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
            </svg>
          </a>
          <p className="game-small">Opens {site}</p>
        </div>
      )}
      {told === "booked" ? (
        <section className="game-card">
          <h2>You’ve told the host</h2>
          <p className="game-soft">They know you’ve booked your spot.</p>
        </section>
      ) : (
        <form className="game-card" onSubmit={(e) => (e.preventDefault(), tell("interested"))} noValidate>
          <h2>{told ? "Booked your spot?" : "Tell the host"}</h2>
          {told ? (
            <p className="game-soft">The host knows you’re interested.</p>
          ) : (
            <input
              ref={field}
              value={name}
              onChange={(e) => (setName(e.target.value), setProblem(null))}
              maxLength={20}
              autoComplete="given-name"
              autoCapitalize="words"
              placeholder="Your first name"
              aria-label="Your first name"
              aria-invalid={Boolean(problem)}
              aria-describedby={problem ? "game-problem" : undefined}
            />
          )}
          <p id="game-problem" role="alert" className="game-problem">
            {problem}
          </p>
          <div className="game-pair">
            {bookingUrl && (
              <button type="button" className="game-dark" disabled={sending} onClick={() => tell("booked")}>
                I’ve booked
              </button>
            )}
            {!told && (
              <button type="submit" className={bookingUrl ? "game-dark" : "game-main"} disabled={sending}>
                I’m interested
              </button>
            )}
          </div>
        </form>
      )}
      <p className="game-small game-privacy">Only people in the game see your name, and we delete it 30 days after.</p>
      <button className="game-dark" onClick={openApp}>
        Open in PadelHunt
      </button>
      <p className="game-small" role="status">
        {noApp && (
          <>
            Not got the app? <a href="/waitlist">Get PadelHunt</a>
          </>
        )}
      </p>
    </main>
  );
}
