"use client";

import { ReactNode, useEffect, useId, useRef } from "react";

/** Replaces a form once it is sent. Takes focus, so it is seen and read out. */
export default function SentNotice({
  title,
  className = "",
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <div
      id={id}
      ref={box}
      tabIndex={-1}
      role="group"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      className={`notice-success ${className}`}
    >
      <h3 id={`${id}-title`} className="text-xl">
        {title}
      </h3>
      <div id={`${id}-text`}>{children}</div>
    </div>
  );
}
