"use client";

import SiteHeader from "@/components/SiteHeader";

/** Something broke while drawing a page. Try again, or read the text version. */
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="page">
      <SiteHeader current="explore" />
      <main id="main">
        <div className="page-head">
          <div>
            <h1>This page did not load</h1>
            <p>
              Something went wrong on our side or on the way to you. Nothing you entered was sent
              anywhere. Try again, or read the same facts as text.
            </p>
            <div className="panel-actions">
              <button type="button" className="btn-solid" onClick={reset}>
                Try again
              </button>
              <a className="btn" href="/outline">
                Read it as text
              </a>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
