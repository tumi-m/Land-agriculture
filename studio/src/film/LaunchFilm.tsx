/**
 * The launch film: one shot of the relief model (LandStage), the names of
 * its places standing on it (Names), and the words of each beat over both.
 */
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, Html5Audio, Sequence, staticFile, useCurrentFrame, useDelayRender } from "remotion";
import { LandStage } from "./LandStage";
import { Names } from "./Names";
import { CountryWords, EndWords, LayerWords, NoticeWords, ProcessSheet, TitleWords, type FilmProps } from "./Words";
import { loadLand, type Land } from "./land";
import { aim } from "./shot";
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
  process: ProcessSheet,
} as const;

export function LaunchFilm({ siteUrl, draft = false, wordless = false }: FilmProps) {
  const frame = useCurrentFrame();
  const land = useLand();
  const camera = useMemo(() => new THREE.PerspectiveCamera(), []);
  aim(camera, frame);

  return (
    <AbsoluteFill style={{ background: PALETTE.sea, color: PALETTE.ink, fontFamily: FONTS.ui }}>
      {land && <LandStage land={land} frame={frame} draft={draft} />}
      {land && !wordless && <Names land={land} camera={camera} frame={frame} />}
      {!wordless && (Object.keys(WORDS) as (keyof typeof WORDS)[]).map((name) => {
        const Words = WORDS[name];
        return (
          <Sequence key={name} name={name} from={SCENES[name].from} durationInFrames={SCENES[name].duration}>
            <Words />
          </Sequence>
        );
      })}
      <Sequence name="end" from={SCENES.end.from} durationInFrames={SCENES.end.duration}>
        {!wordless && <EndWords siteUrl={siteUrl} />}
      </Sequence>
      <Html5Audio src={staticFile("sound/score.wav")} />
    </AbsoluteFill>
  );
}
