import { Composition } from "remotion";
import { LaunchFilm } from "./film/LaunchFilm";
import type { FilmProps } from "./film/Words";
import { DURATION, FPS, HEIGHT, WIDTH } from "./film/timeline";

const props: FilmProps = {};

/** One shot, so one composition: scrub to a beat to work on it. */
export const Root = () => (
  <Composition
    id="Launch"
    component={LaunchFilm}
    durationInFrames={DURATION}
    defaultProps={props}
    fps={FPS}
    width={WIDTH}
    height={HEIGHT}
  />
);
