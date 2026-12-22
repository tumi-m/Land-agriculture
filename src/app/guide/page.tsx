import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import {
  Directory,
  FinanceSection,
  PolicySection,
  ProcessSection,
  RiskSection,
} from "@/components/Sections";
import FilmTour from "@/components/FilmTour";
import Pathfinder from "@/components/Pathfinder";
import ProvinceRanking from "@/components/ProvinceRanking";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { IconArrowRight } from "@/components/ui/icons";
import { CONTENT_REVIEWED, SOURCE_NOTE } from "@/content/meta";
import { TOTAL_DAYS } from "@/content/process";
import { shortDate } from "@/lib/format";
import { PathfinderPanel } from "./panels";
import SectionNav from "./SectionNav";

export const metadata: Metadata = {
  title: "Application guide | Asbonge Land Locator",
  description:
    "How to apply for state agricultural land in South Africa: your route, the application process, money and finance, history, what goes wrong, and offices.",
};

const SECTIONS: { id: string; label: string }[] = [
  { id: "route", label: "Your route" },
  { id: "applying", label: "Applying" },
  { id: "money", label: "Money" },
  { id: "history", label: "History" },
  { id: "reality", label: "What goes wrong" },
  { id: "offices", label: "Offices" },
];

/** Each heading says what its section comes to, so the page can be skimmed. */
function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="guide-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      {children}
    </section>
  );
}

export default function GuidePage() {
  return (
    <div className="guide">
      <a className="skip-link" href="#route">
        Skip to your route
      </a>
      <SiteHeader current="guide" />

      <main>
        <div className="guide-opening">
          <div>
            <h1>How to apply for state farmland</h1>
            <p>
              Watch the film to see how it works. Then answer four questions to find your lease,
              your rent, your funding and the office that takes your form.
            </p>
            <a className="btn-solid" href="#route">
              Start the four questions <IconArrowRight />
            </a>
          </div>
          <FilmTour />
        </div>

        <div className="guide-body">
          <aside>
            <SectionNav sections={SECTIONS} />
            <p>
              Reviewed {shortDate(CONTENT_REVIEWED)}. Officials and phone numbers change, so confirm
              with the office before you apply.
            </p>
          </aside>

          <div className="guide-sheet">
            <Section id="route" title="Four questions find your route">
              {/* The same questions, unanswered, until the link's own answers are read. */}
              <Suspense fallback={<Pathfinder />}>
                <PathfinderPanel />
              </Suspense>
            </Section>

            <Section
              id="applying"
              title={`Allow ${Math.round(TOTAL_DAYS / 30)} months from closing day to a signed lease`}
            >
              <ProcessSection />
            </Section>

            <Section id="money" title="Banks will not lend on a state lease, so look to grants">
              <FinanceSection />
            </Section>

            <Section id="history" title="Why the state is your landlord">
              <PolicySection />
            </Section>

            <Section id="reality" title="What goes wrong, and what to do about it">
              <RiskSection />
            </Section>

            <Section id="offices" title="Who to phone, and where the form goes">
              <Directory />
              <ProvinceRanking />
            </Section>
          </div>
        </div>
      </main>

      <SiteFooter>
        <p>{SOURCE_NOTE}</p>
        <p>Reviewed {shortDate(CONTENT_REVIEWED)}. Nothing here is an offer.</p>
      </SiteFooter>
    </div>
  );
}
