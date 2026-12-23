import FarmStayForm from "@/components/FarmStayForm";
import { STAY_PRICES } from "@/lib/farmStay";
import { whatsappLink } from "@/lib/site";

const OPTIONS = [
  ["Private room", STAY_PRICES.room, "Two rooms, each for 2 to 3 people."],
  ["Bed in the hall", STAY_PRICES.hall, "Floor bedding in a wide, comfortable hall. It is shared, so less private."],
  ["Meals", STAY_PRICES.meals, "For one or two meals. Food is not included in the stay."],
];

/** `open` is the owner's switch. Closed, it only says what is planned. */
const WORDS = {
  closed: {
    eyebrow: "Coming later",
    lead: "We are building a wooden home with views of the pine forest. It is our family home, not a hotel: come for our apples and our village life.",
    season:
      "Stays will be for orchard visitors in the fruit season, starting with apples from September to November. We suggest one night and two days, so you can pick fruit the next morning. Bookings are not open yet.",
    ask: "Hi! Please tell me when farm stays open.",
  },
  open: {
    eyebrow: "Farm stay",
    lead: "A wooden home with views of the pine forest. It is our family home, not a hotel: come for our apples and our village life.",
    season:
      "Stays are for orchard visitors, for nights from 1 September to 30 November, up to 3 nights. We suggest one night and two days, so you can pick fruit the next morning. Send a request and we will contact you to confirm it.",
    ask: "Hi! I have a question about a farm stay.",
  },
};

export default function FarmStay({ open = false }: { open?: boolean }) {
  const words = open ? WORDS.open : WORDS.closed;
  return (
    <section id="farm-stay" className="section bg-pine-50">
      <div className="wrap">
        <p className="eyebrow">{words.eyebrow}</p>
        <h2 className="section-title">Stay in our home</h2>
        <p className="lead">{words.lead}</p>
        <p className="mt-2 text-mist-700">{words.season}</p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-3">
          {OPTIONS.map(([name, price, text]) => (
            <li key={name} className="card">
              <h3 className="text-lg">{name}</h3>
              <p className="mt-1 font-bold">{price}</p>
              <p className="mt-1 text-sm leading-relaxed text-mist-700">{text}</p>
            </li>
          ))}
        </ul>
        {open && <FarmStayForm />}
        <a href={whatsappLink(words.ask)} target="_blank" rel="noopener noreferrer" className="btn-outline mt-6">
          Ask about stays on WhatsApp
        </a>
      </div>
    </section>
  );
}
