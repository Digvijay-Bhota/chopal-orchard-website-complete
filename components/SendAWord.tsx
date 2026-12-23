"use client";

import { useState } from "react";
import { whatsappLink } from "@/lib/site";

/** A visitor's note to the orchard. It opens in WhatsApp; the site stores nothing. */
export default function SendAWord() {
  const [note, setNote] = useState("");
  const message = note.trim() ? `Hi! ${note.trim()}` : "Hi! I would like to say something to your orchard.";

  return (
    <section id="send-a-word" className="section bg-white">
      <div className="wrap max-w-2xl">
        <p className="eyebrow">Say hello</p>
        <h2 className="section-title">Send a word to our orchard</h2>
        <p className="lead">
          Tell us what you would like to see and say. Your message opens in WhatsApp, where you can check it and send it.
        </p>
        <label htmlFor="word-note" className="mt-6 block text-sm font-medium">
          Your message
        </label>
        <textarea
          id="word-note"
          rows={4}
          maxLength={500}
          className="input mt-1"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <a href={whatsappLink(message)} target="_blank" rel="noopener noreferrer" className="btn-whatsapp mt-4">
          Send on WhatsApp
        </a>
      </div>
    </section>
  );
}
