"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Film, FilmWords } from "@/components/FilmTour";
import { IconArrowRight, IconClose } from "@/components/ui/icons";

/**
 * The film, played over the explorer for someone who has just arrived. It is
 * only here while it is open, so closing it stops the sound, and it leads on
 * to the application.
 */
export default function FilmDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      className="dialog film-dialog"
      aria-labelledby="film-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current.close();
      }}
    >
      <div className="dialog-head">
        <h2 id="film-title">The land, the notices and the wait</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Close the film"
          onClick={() => dialog.current?.close()}
        >
          <IconClose />
        </button>
      </div>
      <div className="dialog-body">
        <Film playing />
        <FilmWords />
        <Link className="btn-solid" href="/guide#route">
          Find my route to a lease <IconArrowRight />
        </Link>
      </div>
    </dialog>
  );
}
