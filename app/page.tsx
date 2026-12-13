import type { Metadata } from "next";
import Site from "./Site";
import { homeMetadata } from "../lib/site-pages";

export const metadata: Metadata = homeMetadata;

export default function Home() {
  return <Site />;
}
