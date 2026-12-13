import { Fragment } from "react";

// Camotive on Instagram and TikTok: one place for the links, so every page
// shows the same names and handle.
export const socials = [
  { name: "Instagram", href: "https://www.instagram.com/camotivedetailing/" },
  { name: "TikTok", href: "https://www.tiktok.com/@camotivedetailing" },
] as const;
const handle = "@camotivedetailing";

export function SocialLinks({ className = "", showHandle = true }: { className?: string; showHandle?: boolean }) {
  return <div className={`social-links ${className}`}>
    {/* A space between the links keeps them separate words in the page text (layout ignores it). */}
    {socials.map(({ name, href }, i) => <Fragment key={name}>{i > 0 && " "}<a className="social-link" href={href} target="_blank" rel="noopener noreferrer">
      <strong>{name}</strong>{showHandle && <> <span>{handle}</span></>}<span className="sr-only"> (opens in a new tab)</span>
    </a></Fragment>)}
  </div>;
}

// A call-out for following along: on the home page as its own section, and on
// Our Work right under the photos (`inset`, without section spacing).
export function FollowBand({ inset = false }: { inset?: boolean }) {
  return <section className={`follow-band ${inset ? "follow-band-inset" : "section"}`} aria-labelledby={inset ? "follow-work" : "follow-home"}>
    <div className="follow-panel">
      <div>
        <h2 id={inset ? "follow-work" : "follow-home"}>Follow the work as it happens.</h2>
        <p>Photos and short videos from recent details around San Antonio, on Instagram and TikTok.</p>
      </div>
      <SocialLinks />
    </div>
  </section>;
}
