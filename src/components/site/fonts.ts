import { Anybody, Instrument_Sans } from "next/font/google";

/** Stretchy display face: headlines widen as they scroll, like cloth being pulled flat. */
const display = Anybody({ subsets: ["latin"], axes: ["wdth"], variable: "--font-ws-display", display: "swap" });
const text = Instrument_Sans({ subsets: ["latin"], variable: "--font-ws-text", display: "swap" });

/** Type of the customer-facing pages: the shop's website and its order page. */
export const siteFonts = `${display.variable} ${text.variable}`;
