import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

/**
 * The app's typefaces, served from public/fonts (staged by `npm run design`).
 * loadFont holds the render until each face is ready, so no frame is drawn
 * in a fallback font. The italic is for water, as on a printed map.
 */
const LETTER = "Gentium Book Plus";
const UI = "Source Sans 3";
/** As CSS wants them: a name with a word that starts with a digit is quoted. */
export const FONTS = { letter: `"${LETTER}"`, ui: `"${UI}"` } as const;

const face = (family: string, file: string, weight: string, style = "normal") =>
  void loadFont({ family, url: staticFile(`fonts/${file}.woff`), weight, style });

face(LETTER, "gentium-700", "700");
face(LETTER, "gentium-400", "400");
face(LETTER, "gentium-400-italic", "400", "italic");
face(UI, "source-sans-400", "400");
face(UI, "source-sans-600", "600");
