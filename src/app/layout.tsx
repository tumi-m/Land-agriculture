import type { Metadata, Viewport } from "next";
import { Gentium_Book_Plus, Source_Sans_3 } from "next/font/google";
import "maplibre-gl/dist/maplibre-gl.css";
import "../styles/tokens.css";
import "./globals.css";
import "../styles/controls.css";
import "../styles/frame.css";
import "../styles/model.css";
import "../styles/district-card.css";
import "../styles/land.css";
import "../styles/panel.css";
import "../styles/compare.css";
import "../styles/pages.css";
import "../styles/farm.css";
import "../styles/guide.css";
import "../styles/search.css";
import "../styles/motion.css";
import "../styles/utilities.css";
import "../styles/print.css";

const sans = Source_Sans_3({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

/** Place names and headings; the italic is for water, as on a printed map. */
const display = Gentium_Book_Plus({
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "700"],
  style: ["normal", "italic"],
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: "Asbonge Land Locator",
  description:
    "Explore South African state agricultural land in 3D. Compare historical provincial figures, understand farming systems, and plan your application and funding route.",
  applicationName: "Asbonge Land Locator",
  keywords: [
    "agricultural land",
    "South Africa",
    "land redistribution",
    "state land lease",
    "poultry farming",
    "emerging farmers",
  ],
  openGraph: {
    title: "Asbonge Land Locator",
    description:
      "State agricultural land released for farming in South Africa, province by province.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: [
    // Literal colours: meta theme-color takes no CSS variables.
    // They mirror --sea in src/styles/tokens.css.
    { media: "(prefers-color-scheme: light)", color: "#8FC3CF" },
    { media: "(prefers-color-scheme: dark)", color: "#123F4D" },
  ],
};

/** Applies the stored or system theme before first paint so the page never flashes. */
const THEME_SCRIPT = `(function(){try{var s=localStorage.getItem('all-theme');var d=s?s==='dark':matchMedia('(prefers-color-scheme: dark)').matches;if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en-ZA"
      className={`${sans.variable} ${display.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
