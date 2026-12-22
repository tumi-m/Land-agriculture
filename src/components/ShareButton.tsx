"use client";

import { useRef, useState } from "react";

/**
 * Hands the page to the phone's own share sheet, which is where WhatsApp and
 * SMS are. Where there is none, it copies the address; where that is refused
 * too, it shows the address to copy by hand.
 */
export default function ShareButton({ title, text }: { title: string; text: string }) {
  const [says, setSays] = useState("");
  const [address, setAddress] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const share = async () => {
    const url = window.location.origin + window.location.pathname;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (error) {
        // Closing the sheet is an answer, not a failure.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setSays("Link copied");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setSays(""), 4000);
    } catch {
      setAddress(url);
    }
  };
  return (
    <>
      <button type="button" className="btn" onClick={share}>
        {says || "Share"}
      </button>
      {address && (
        <label className="field">
          Copy this address
          <input readOnly autoFocus value={address} onFocus={(e) => e.currentTarget.select()} />
        </label>
      )}
      <span className="sr-only" role="status">
        {says}
      </span>
    </>
  );
}

/** One or two sheets of A4 to take to the office. */
export function PrintButton() {
  return (
    <button type="button" className="btn" onClick={() => window.print()}>
      Print
    </button>
  );
}
