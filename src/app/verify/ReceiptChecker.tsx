"use client";

/**
 * The /verify body: runs the three t4 statements on a pasted receipt, in the
 * browser, with nothing leaving the device. The page's honesty rules are the
 * record's (docs/inventions/01): an empty log is a designed state, every
 * failure names itself, and the last line always says what the check does not
 * prove.
 */
import { useEffect, useRef, useState } from "react";
import type { AdjudicationLog } from "@/lib/adjudication/log";
import {
  parseReceiptText,
  verifyReceipt,
  type ReceiptVerification,
  type StatementResult,
} from "@/lib/adjudication/verify";
import { cx, plural } from "@/lib/format";

type LogState =
  | { state: "loading" }
  | { state: "empty" }
  | { state: "published"; artefacts: number }
  | { state: "unreadable"; message: string };

function shortDigest(digest: string): string {
  return `${digest.slice(0, 6)}…${digest.slice(-4)}`;
}

/** One check: what it claims, whether it held, and why. */
function StatementRow({ statement }: { statement: StatementResult }) {
  return (
    <li>
      <h3>{statement.title}</h3>
      <p className="verify-verdict">
        <span className={cx("chip", statement.ok ? "chip-good" : "chip-critical")}>
          {statement.ok ? "Passed" : "Failed"}
        </span>
        {!statement.ok && statement.reason !== undefined && (
          <span className="chip">{statement.reason}</span>
        )}
      </p>
      <p>{statement.detail}</p>
    </li>
  );
}

function FactsTable({ result }: { result: ReceiptVerification }) {
  const rows: [string, string][] = [
    ["Round", result.facts.round],
    ["Applications in the round", String(result.facts.size)],
    ["Your application (leaf)", result.facts.leaf],
    ["All applications together (root)", result.facts.root],
    ["Steps from yours to the root", String(result.facts.pathLength)],
    ["Rules, as committed", result.facts.commitment],
    ["Rules, worked out again here", result.facts.derivedCommitment],
  ];
  return (
    <table className="verify-facts">
      <caption>The numbers behind this receipt</caption>
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RankingTable({ result }: { result: ReceiptVerification }) {
  if (result.verdict.length === 0) return null;
  return (
    <table className="verify-ranking">
      <caption>The ranking re-derived from the published scores, best first</caption>
      <thead>
        <tr>
          <th scope="col">Rank</th>
          <th scope="col">Application</th>
          <th scope="col">Weighted total</th>
          <th scope="col">Total published</th>
        </tr>
      </thead>
      <tbody>
        {result.verdict.map((row) => (
          <tr key={row.leaf} className={cx(row.leaf === result.facts.leaf && "is-yours")}>
            <td>{row.rank + 1}</td>
            <td title={row.leaf}>
              {shortDigest(row.leaf)}
              {row.leaf === result.facts.leaf && <b> Yours</b>}
            </td>
            <td>{row.total}</td>
            <td>{result.publishedTotals[row.leaf] ?? "Not published"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function ReceiptChecker() {
  const [log, setLog] = useState<LogState>({ state: "loading" });
  const [text, setText] = useState("");
  const [result, setResult] = useState<ReceiptVerification | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/adjudication/log.json")
      .then((response) => {
        if (!response.ok) {
          throw new Error(`the log could not be fetched (${response.status})`);
        }
        return response.json() as Promise<AdjudicationLog>;
      })
      .then((parsed) => {
        if (cancelled) return;
        setLog(
          parsed.entries.length === 0
            ? { state: "empty" }
            : { state: "published", artefacts: parsed.entries.length },
        );
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLog({
          state: "unreadable",
          message: error instanceof Error ? error.message : String(error),
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function check() {
    const parsed = parseReceiptText(text);
    if (!parsed.ok) {
      setResult(null);
      setParseError(parsed.message);
      return;
    }
    setParseError(null);
    setResult(await verifyReceipt(parsed.receipt));
  }

  // The answer lands below the button, so take the reader to it.
  useEffect(() => {
    if (result) heading.current?.focus();
  }, [result]);

  const passed = result?.statements.filter((s) => s.ok).length ?? 0;
  const total = result?.statements.length ?? 0;

  return (
    <div className="verify">
      <section aria-labelledby="log-heading" className="verify-log">
        <h2 id="log-heading">The published log</h2>
        {log.state === "loading" && <p>Reading the published log…</p>}
        {log.state === "empty" && (
          <>
            <p>
              <b>No round has been published yet.</b>
            </p>
            <p>
              When a real adjudication round is published, its records and
              signed heads appear here, and receipts check against them. Until
              then the log stays empty. Sample data is never added.
            </p>
          </>
        )}
        {log.state === "published" && (
          <p>
            The published log holds {log.artefacts} {plural(log.artefacts, "record")}. A receipt
            still carries its own copies, and the three checks here run on the
            receipt you hold.
          </p>
        )}
        {log.state === "unreadable" && (
          <p>
            The published log cannot be read right now: {log.message}. You can
            still check a receipt you hold.
          </p>
        )}
      </section>

      <section aria-labelledby="check-heading" className="verify-check">
        <h2 id="check-heading">Check a receipt</h2>
        <p>
          Paste the receipt you were given when your application was scored.
          Three checks run in this browser. Your receipt is never sent
          anywhere.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void check();
          }}
        >
          <label className="field">
            The receipt
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={8}
              spellCheck={false}
              aria-invalid={parseError !== null}
              aria-describedby={parseError === null ? undefined : "receipt-error"}
              placeholder='{"version": 1, "round": "…"}'
            />
          </label>
          {parseError !== null && (
            <p id="receipt-error" role="alert" className="verify-error">
              {parseError}
            </p>
          )}
          <button type="submit" disabled={text.trim() === ""} className="btn-solid">
            Check this receipt
          </button>
        </form>
      </section>

      {result !== null && (
        <section aria-labelledby="result-heading" className="verify-result">
          <h2 id="result-heading" ref={heading} tabIndex={-1}>
            {result.ok ? "This receipt checks out." : "This receipt does not check out."}
          </h2>
          <p>
            {passed} of {total} checks passed.
          </p>
          <ul>
            {result.statements.map((statement) => (
              <StatementRow key={statement.id} statement={statement} />
            ))}
          </ul>
          <FactsTable result={result} />
          <RankingTable result={result} />
        </section>
      )}

      <section aria-labelledby="limits-heading" className="verify-limits">
        <h2 id="limits-heading">What this does not prove</h2>
        <p>
          The three checks compare the numbers a receipt carries. They do not
          prove who typed a score, or that the score was fair.
        </p>
        <p>
          What they give is a record that cannot be changed quietly, and a
          tally anyone can work out again, so the people who decide can be held
          to the rules they published.
        </p>
      </section>
    </div>
  );
}
