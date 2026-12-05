import type { Metadata } from "next";
import { Crimson_Text, DM_Sans, Inter, JetBrains_Mono } from "next/font/google";
import SiteHeader from "./SiteHeader";
import Toaster from "./Toaster";
import { THEME_IDS, THEME_KEY } from "./theme-list";
import { PLATFORM_OWNER } from "@/lib/site";
import "./globals.css";

// One font family per theme. Only the fonts the chosen theme uses are downloaded.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"], display: "swap", preload: false });
const crimson = Crimson_Text({
  variable: "--font-crimson",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
  preload: false,
});
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], display: "swap", preload: false });

export const metadata: Metadata = {
  title: "Stilus LMS",
  description: `Online courses and Bible study from ${PLATFORM_OWNER}`,
  applicationName: "Stilus LMS",
  authors: [{ name: PLATFORM_OWNER }],
  creator: PLATFORM_OWNER,
  publisher: PLATFORM_OWNER,
};

// Runs before the page is painted, so the saved theme, lesson text size and
// focus mode never flash in late.
// With nothing saved, a computer set to dark mode starts on the Dark theme.
const applyTheme = `(function(){var t;try{t=localStorage.getItem(${JSON.stringify(THEME_KEY)})}catch(e){}
if(${JSON.stringify(THEME_IDS)}.indexOf(t)<0){t=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"clean"}
var d=document.documentElement;d.dataset.theme=t;
try{var s=parseFloat(localStorage.getItem("stilus-read-scale"));if(s>=0.8&&s<=1.6)d.style.setProperty("--read-scale",s);
if(sessionStorage.getItem("stilus-focus")==="on")d.dataset.focus="on"}catch(e){}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${dmSans.variable} ${crimson.variable} ${jetbrains.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <script dangerouslySetInnerHTML={{ __html: applyTheme }} />
        <SiteHeader />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
