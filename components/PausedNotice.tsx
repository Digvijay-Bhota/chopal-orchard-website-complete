import { whatsappLink } from "@/lib/site";

/** Stands in for a form the owner has paused. */
export default function PausedNotice({ title, ask, className = "" }: { title: string; ask: string; className?: string }) {
  return (
    <div className={`card ${className}`}>
      <p className="font-bold">{title}</p>
      <a className="btn-whatsapp mt-4" href={whatsappLink(ask)} target="_blank" rel="noopener noreferrer">
        Message us on WhatsApp
      </a>
    </div>
  );
}
