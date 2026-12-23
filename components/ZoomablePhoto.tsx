"use client";

import { ImgHTMLAttributes, useRef, useState } from "react";
import Photo from "@/components/Photo";

/** A photo that opens large on a tap. The large copy is loaded only then. */
export default function ZoomablePhoto({
  large,
  ...photo
}: ImgHTMLAttributes<HTMLImageElement> & { src: string; alt: string; large: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="block w-full cursor-zoom-in"
        aria-label={`See larger: ${photo.alt}`}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <Photo {...photo} />
      </button>
      {/* A tap anywhere closes it, and so does the Escape key. */}
      <dialog
        ref={dialog}
        aria-label={photo.alt}
        onClose={() => setOpen(false)}
        onClick={() => dialog.current?.close()}
        className="m-auto w-[min(96vw,60rem)] max-w-none rounded-2xl bg-white p-3 backdrop:bg-black/85"
      >
        {open && <Photo src={large} alt={photo.alt} className="max-h-[75vh] w-full rounded-xl object-contain" />}
        <button type="button" className="btn-outline mt-3 w-full">
          Close
        </button>
      </dialog>
    </>
  );
}
