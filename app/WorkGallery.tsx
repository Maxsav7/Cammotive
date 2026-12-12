"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type Kind = "Exterior" | "Interior" | "Coating";
// Newest work first. `sized` photos come as 600 px and 1200 px WebP (name-600.webp,
// name.webp); the older ones are single 1200 px JPEGs.
const photos: { file: string; caption: string; kind: Kind; sized?: true }[] = [
  { file: "amg-gt63-side", caption: "Mercedes-AMG GT 63 in satin orange, side profile", kind: "Exterior", sized: true },
  { file: "amg-gt63-front", caption: "Mercedes-AMG GT 63, front three-quarter", kind: "Exterior", sized: true },
  { file: "amg-gt63-garage", caption: "Mercedes-AMG GT 63, rear three-quarter", kind: "Exterior", sized: true },
  { file: "amg-gt63-hood", caption: "Mercedes-AMG GT 63 hood and grille", kind: "Exterior", sized: true },
  { file: "amg-gt63-wheel", caption: "Mercedes-AMG GT 63 wheel and red brake caliper", kind: "Exterior", sized: true },
  { file: "amg-gt63-rear", caption: "Mercedes-AMG GT 63 from behind", kind: "Exterior", sized: true },
  { file: "amg-gt63-badge", caption: "AMG badge and tail light up close", kind: "Exterior", sized: true },
  { file: "amg-gt63-trunk-badge", caption: "GT 63 badge on the trunk lid", kind: "Exterior", sized: true },
  { file: "amg-gt63-fender", caption: "V8 Biturbo badge and fender vent", kind: "Exterior", sized: true },
  { file: "jeep-392-front-seats", caption: "Jeep Wrangler Rubicon 392 front seats in red and black leather", kind: "Interior", sized: true },
  { file: "jeep-392-dash", caption: "Jeep Wrangler Rubicon 392 dashboard and center stack", kind: "Interior", sized: true },
  { file: "jeep-392-steering", caption: "Jeep Wrangler steering wheel and gauges", kind: "Interior", sized: true },
  { file: "jeep-392-console", caption: "Jeep Wrangler center console and shifters", kind: "Interior", sized: true },
  { file: "jeep-392-rear-seats", caption: "Jeep Wrangler Rubicon 392 rear seats", kind: "Interior", sized: true },
  { file: "jeep-392-door", caption: "Jeep Wrangler driver's door panel", kind: "Interior", sized: true },
  { file: "jeep-392-cargo", caption: "Jeep Wrangler Rubicon 392 cargo area with its custom subwoofer box", kind: "Interior", sized: true },
  { file: "jeep-392-cargo-detail", caption: "Custom subwoofer enclosure up close", kind: "Interior", sized: true },
  { file: "chevrolet-steering", caption: "Chevrolet steering wheel and dash", kind: "Interior", sized: true },
  { file: "chevrolet-rear-seats", caption: "Cloth rear seats", kind: "Interior", sized: true },
  { file: "mach-e-front", caption: "Mustang Mach-E GT after ceramic coating", kind: "Coating" },
  { file: "mach-e-side", caption: "Mustang Mach-E GT coated profile", kind: "Coating" },
  { file: "maverick-front", caption: "Ford Maverick after ceramic coating", kind: "Coating" },
  { file: "mercedes-cla-rear", caption: "Mercedes-Benz CLA after ceramic coating", kind: "Coating" },
  { file: "mclaren-hero", caption: "McLaren exterior with dihedral door raised", kind: "Exterior" },
  { file: "mclaren-interior", caption: "McLaren red leather and Alcantara interior", kind: "Interior" },
  { file: "mclaren-front", caption: "McLaren front exterior finish", kind: "Exterior" },
  { file: "mclaren-rear", caption: "McLaren rear during its wash", kind: "Exterior" },
  { file: "mercedes-wheel", caption: "Mercedes-Benz wheel and tire detail", kind: "Exterior" },
  { file: "lamborghini-foam", caption: "Lamborghini foam wash", kind: "Exterior" },
  { file: "tundra-exterior", caption: "Toyota Tundra exterior finish", kind: "Exterior" },
  { file: "tundra-cabin", caption: "Toyota Tundra front cabin", kind: "Interior" },
  { file: "bmw-foam", caption: "BMW foam wash", kind: "Exterior" },
  { file: "tundra-rear-seats", caption: "Toyota Tundra rear seats and floor", kind: "Interior" },
  { file: "tundra-console", caption: "Toyota Tundra center console", kind: "Interior" },
];

// How long each set of photos stays before the next one slides in.
const ADVANCE_MS = 5000;
// Visitors who ask for less motion get no sliding, and the slideshow starts paused.
const LESS_MOTION = "(prefers-reduced-motion: reduce)";
const smooth = () => !matchMedia(LESS_MOTION).matches;
const watchMotion = (changed: () => void) => {
  const query = matchMedia(LESS_MOTION);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

const Arrow = ({ back }: { back?: boolean }) => <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;

export default function WorkGallery() {
  const [filter, setFilter] = useState("All");
  const shown = photos.filter(photo => filter === "All" || photo.kind === filter);
  const track = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const carousel = useRef<HTMLDivElement>(null);
  const [first, setFirst] = useState(0);
  const [perView, setPerView] = useState(1);
  const lessMotion = useSyncExternalStore(watchMotion, () => !smooth(), () => false);
  const [choice, setChoice] = useState<boolean | null>(null); // the visitor's Play/Pause choice, once made
  const playing = choice ?? !lessMotion;
  const [held, setHeld] = useState(false); // pointer over it or keyboard focus inside it
  const [onScreen, setOnScreen] = useState(false);
  const [restart, setRestart] = useState(0); // after a manual move, wait a full interval again

  // One step = one photo's width plus the gap.
  const step = useCallback(() => {
    const el = track.current, slide = el?.firstElementChild as HTMLElement | null;
    return el && slide ? slide.offsetWidth + (parseFloat(getComputedStyle(el).columnGap) || 0) : 0;
  }, []);
  // Which photos are in view, and where the position bar sits. The bar is moved
  // directly so scrolling doesn't re-render every photo.
  const measure = useCallback(() => {
    const el = track.current, width = step();
    if (!el || !width) return;
    setFirst(Math.round(el.scrollLeft / width));
    setPerView(Math.max(1, Math.floor((el.clientWidth + 2) / width)));
    if (bar.current) {
      bar.current.style.width = `${(el.clientWidth / el.scrollWidth) * 100}%`;
      bar.current.style.transform = `translateX(${(el.scrollLeft / el.clientWidth) * 100}%)`;
    }
  }, [step]);

  const move = useCallback((direction: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const width = step();
    if (!width) return;
    // Works from the photo it's sliding to, so a click mid-slide counts from there.
    const end = el.scrollWidth - el.clientWidth;
    const at = Math.round(el.scrollLeft / width);
    const atEnd = el.scrollLeft >= end - width / 2;
    // It goes round: past the last photos back to the first, and the other way.
    const left = direction > 0 ? (atEnd ? 0 : Math.min((at + 1) * width, end)) : (at === 0 ? end : (at - 1) * width);
    el.scrollTo({ left, behavior: smooth() ? "smooth" : "auto" });
  }, [step]);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure, filter]);
  useEffect(() => {
    const el = carousel.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const running = playing && !held && onScreen;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => { if (!document.hidden) move(1); }, ADVANCE_MS);
    return () => clearInterval(id);
  }, [running, move, restart, filter]);

  const choose = (label: string) => {
    setFilter(label);
    track.current?.scrollTo({ left: 0 });
  };
  const nudge = () => setRestart(n => n + 1);
  const total = shown.length;
  const last = Math.min(first + perView, total);
  const position = last > first + 1 ? `${first + 1}–${last} of ${total}` : `${first + 1} of ${total}`;

  return <section className="section work-gallery">
    <div className="gallery-heading"><div><p className="eyebrow">Our work</p><h2>Care you can see.</h2></div><div className="gallery-filters" role="group" aria-label="Filter project photos">{["All", "Exterior", "Interior", "Coating"].map(label => <button type="button" key={label} aria-pressed={filter === label} onClick={() => choose(label)}>{label}</button>)}</div></div>
    <div className="work-carousel" ref={carousel} role="region" aria-roledescription="carousel" aria-label="Project photos"
      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false); }}>
      <div className="work-track" id="work-track" ref={track} onScroll={measure} onPointerDown={nudge} onWheel={nudge}>
        {shown.map(({ file, caption, sized }, i) => <div className="work-slide" key={file} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${total}`}>
          <figure>
            <a href={`/work/${file}.${sized ? "webp" : "jpg"}`} target="_blank" rel="noopener noreferrer" aria-label={`View full photo: ${caption} (opens in a new tab)`}>
              <img src={sized ? `/work/${file}-600.webp` : `/work/${file}.jpg`} srcSet={sized ? `/work/${file}-600.webp 600w, /work/${file}.webp 1200w` : undefined}
                sizes={sized ? "(max-width: 760px) 80vw, (max-width: 1140px) 42vw, 30vw" : undefined}
                alt={caption} width="1200" height="1600" loading={i < 4 ? "eager" : "lazy"} decoding="async"/>
            </a>
            <figcaption>{caption}</figcaption>
          </figure>
        </div>)}
      </div>
      <div className="work-controls">
        <p className="work-count" aria-live={running ? "off" : "polite"}>{position}</p>
        <span className="work-progress" aria-hidden="true"><span ref={bar}/></span>
        <button type="button" className="work-button" onClick={() => setChoice(!playing)} aria-label={playing ? "Pause slideshow" : "Play slideshow"}>
          {playing
            ? <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M8 5v14M16 5v14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/></svg>
            : <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>}
        </button>
        <button type="button" className="work-button" onClick={() => { move(-1); nudge(); }} aria-label="Previous photos" aria-controls="work-track"><Arrow back/></button>
        <button type="button" className="work-button" onClick={() => { move(1); nudge(); }} aria-label="Next photos" aria-controls="work-track"><Arrow/></button>
      </div>
    </div>
    <div className="section-heading video-heading"><p className="eyebrow">In motion</p><h2>A closer look.</h2><p>Ceramic and glass coating, and a Lamborghini foam wash, up close.</p></div>
    <div className="work-videos">{[["mach-e-ceramic", "Mustang Mach-E GT — ceramic coating walk-around"], ["glass-coating", "Glass coating application"], ["detail-2282", "Lamborghini foam wash"]].map(([file, caption]) => <figure key={file}><video controls playsInline preload="none" poster={`/work/${file}.jpg`} aria-label={caption}><source src={`/work/${file}.mp4`} type="video/mp4"/>Your browser does not support video. <a href={`/work/${file}.mp4`}>Open the video</a>.</video><figcaption>{caption}</figcaption></figure>)}</div>
    <div className="work-social-links"><a href="https://www.instagram.com/camotivedetailing/" target="_blank" rel="noopener noreferrer">More on Instagram</a><a href="https://www.tiktok.com/@camotivedetailing" target="_blank" rel="noopener noreferrer">Follow on TikTok</a></div>
  </section>;
}
