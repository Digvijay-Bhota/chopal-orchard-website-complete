import { telHref, whatsappHref } from "@/lib/phone";

/** Call, WhatsApp and email buttons for someone who sent a request. */
export default function ContactLinks({
  name,
  phone,
  email,
  about,
  reference,
}: {
  name: string;
  phone: string;
  email: string;
  about: string;
  reference: string;
}) {
  const whatsapp = whatsappHref(phone, `Hello, this is Chopal Apple Orchard about your ${about} ${reference}.`);
  // The "@" stays readable; everything else is encoded so it cannot add fields to the email.
  const address = encodeURIComponent(email).replace("%40", "@");

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <a href={telHref(phone)} aria-label={`Call ${name}`} className="btn-outline flex-1 px-4">
        Call
      </a>
      {whatsapp && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`WhatsApp ${name}`}
          className="btn-whatsapp flex-1 px-4"
        >
          WhatsApp
        </a>
      )}
      <a
        href={`mailto:${address}?subject=${encodeURIComponent(`Your ${about} ${reference}`)}`}
        aria-label={`Email ${name}`}
        className="btn-outline flex-1 px-4"
      >
        Email
      </a>
    </div>
  );
}
