"use client";
import { useEffect, useRef, useState } from "react";
type Turnstile = { render: (element: HTMLElement, options: Record<string, unknown>) => string; remove: (id: string) => void };
declare global { interface Window { turnstile?: Turnstile } }
let scriptReady: Promise<void> | undefined;
function loadScript() {
  if (window.turnstile) return Promise.resolve();
  if (!scriptReady) scriptReady = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    // Cloudflare asks for the page's nonce on this tag; Turnstile passes it on to what it loads.
    script.nonce = document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce ?? "";
    script.async = true; script.onload = () => resolve(); script.onerror = () => { script.remove(); reject(new Error("Security check unavailable")); };
    document.head.appendChild(script);
  }).catch(error => { scriptReady = undefined; throw error; });
  return scriptReady;
}
export default function BookingChallenge({ siteKey, action, onToken }: { siteKey: string; action: "booking" | "recovery" | "quote"; onToken: (token: string) => void }) {
  // "retry": the check didn't pass this time (often a browser privacy setting), and the
  // widget offers another try; the warning goes as soon as a try passes.
  // "blocked": the check couldn't load at all.
  const container = useRef<HTMLDivElement>(null); const [problem, setProblem] = useState<"" | "retry" | "blocked">("");
  useEffect(() => {
    let active = true; let id: string | undefined;
    loadScript().then(() => {
      if (!active || !container.current || !window.turnstile) return;
      id = window.turnstile.render(container.current, { sitekey: siteKey, action,
        callback: (token: string) => { setProblem(""); onToken(token); },
        "expired-callback": () => onToken(""), "error-callback": () => { onToken(""); setProblem("retry"); } });
    }).catch(() => { if (active) setProblem("blocked"); });
    return () => { active = false; if (id) window.turnstile?.remove(id); };
  }, [siteKey, action, onToken]);
  return <div><div ref={container} />{problem && <p role="alert">{problem === "retry"
    ? "The security check didn't go through. Tap the box above to try again, or call (210) 573-0671."
    : "Security check unavailable. Refresh or call (210) 573-0671."}</p>}</div>;
}
