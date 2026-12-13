import type { ReactNode } from "react";

// JSX drops the line breaks between side-by-side links and buttons, so their words run together in the
// page text that search results, screen readers and copy-and-paste use ("Book a detailCall"). A space
// between them keeps the words apart; flex and grid layouts ignore it, so nothing moves on screen.
export const spaced = (items: ReactNode[]): ReactNode[] => items.flatMap((item, i) => (i ? [" ", item] : [item]));
