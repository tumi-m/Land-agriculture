/**
 * The launch film: one shot of the relief model (LandStage), the names of
 * its places standing on it (Names), the app in a hand beside it (Phone),
 * and the words of each beat.
 */
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, Html5Audio, Sequence, staticFile, useCurrentFrame, useDelayRender } from "remotion";
import { LandStage } from "./LandStage";
import { Names } from "./Names";
import { Phone } from "./Phone";
import { CountryWords, EndWords, LayerWords, NoticeWords, ProcessSheet, RouteWords, TitleWords, type FilmProps } from "./Words";
import { loadLand, type Land } from "./land";
import { aim, onPhone } from "./shot";
import { SCENES } from "./timeline";
import { PALETTE } from "./theme";
import { FONTS } from "../lib/fonts";

function useLand(): Land | null {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const [land, setLand] = useState<Land | null>(null);
  useEffect(() => {
    const hold = delayRender("Building the land");
    loadLand().then((built) => {
      setLand(built);
      continueRender(hold);
    }, cancelRender);
  }, [delayRender, continueRender, cancelRender]);
  return land;
}

const WORDS = {
  title: TitleWords,
  country: CountryWords,
  layers: LayerWords,
  notices: NoticeWords,
  route: RouteWords,
} as const;

export function LaunchFilm({ siteUrl, draft = false, wordless = false }: FilmProps) {
  const frame = useCurrentFrame();
  const land = useLand();
  const camera = useMemo(() => new THREE.PerspectiveCamera(), []);
  aim(camera, frame);

  // Soft behind the phone while its screen is what there is to read.
  const soft = 9 * onPhone(frame);

  return (
    <AbsoluteFill style={{ background: PALETTE.sea, color: PALETTE.ink, fontFamily: FONTS.ui }}>
      <AbsoluteFill style={soft > 0.05 ? { filter: `blur(${soft}px)`, transform: `scale(${1 + soft / 300})` } : undefined}>
        {land && <LandStage land={land} frame={frame} draft={draft} />}
      </AbsoluteFill>
      {land && !wordless && <Names land={land} camera={camera} frame={frame} />}
      {!wordless && (Object.keys(WORDS) as (keyof typeof WORDS)[]).map((name) => {
        const Words = WORDS[name];
        return (
          <Sequence key={name} name={name} from={SCENES[name].from} durationInFrames={SCENES[name].duration}>
            <Words />
          </Sequence>
        );
      })}
      {!wordless && <Phone frame={frame} siteUrl={siteUrl} />}
      {/* The sheet comes up over the phone. */}
      <Sequence name="process" from={SCENES.process.from} durationInFrames={SCENES.process.duration}>
        {!wordless && <ProcessSheet />}
      </Sequence>
      <Sequence name="end" from={SCENES.end.from} durationInFrames={SCENES.end.duration}>
        {!wordless && <EndWords siteUrl={siteUrl} />}
      </Sequence>
      <Html5Audio src={staticFile("sound/score.wav")} />
    </AbsoluteFill>
  );
}
