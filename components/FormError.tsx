import { whatsappLink } from "@/lib/site";

/** Why a request form was not sent, with another way to reach us. What was typed stays in the form. */
export default function FormError({ message, ask }: { message: string; ask: string }) {
  return (
    <div className="notice-error">
      <p role="alert">{message}</p>
      <a className="link inline-flex min-h-12 items-center" href={whatsappLink(ask)} target="_blank" rel="noopener noreferrer">
        Get help on WhatsApp
      </a>
    </div>
  );
}
