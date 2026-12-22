import type { Metadata } from "next";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import ReceiptChecker from "./ReceiptChecker";

export const metadata: Metadata = {
  title: "Verify a receipt | Asbonge Land Locator",
  description:
    "Check a state land adjudication receipt in your browser: the rubric was committed before applications, the application was in the adjudicated set, and the ranking re-derives from the published scores.",
};

export default function VerifyPage() {
  return (
    <div className="page">
      <SiteHeader current="verify" />
      <main id="main">
        <div className="page-head">
          <div>
            <h1>Anyone can check the tally</h1>
            <p>
              State land has gone to connected applicants ahead of farm workers
              and smallholders, with no open scoring and often no reasons
              given. When a round is published with receipts, this page checks
              the rules, the list of applications and the ranking, so you need
              not take the word of whoever ran it.
            </p>
          </div>
        </div>
        <div className="page-sheet">
          <ReceiptChecker />
        </div>
      </main>
      <SiteFooter>
        <p>
          The method is written up in this project&rsquo;s invention record:
          RFC 6962-style Merkle trees, SHA-256 and Ed25519 signed heads. Every
          check runs in your browser and nothing leaves this device.
        </p>
        <p>A receipt is evidence, not a decision. Nothing here is an offer.</p>
      </SiteFooter>
    </div>
  );
}
