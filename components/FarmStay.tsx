import { whatsappLink } from "@/lib/site";

// Planned prices. Bookings stay closed until the home is ready and registered.
const OPTIONS = [
  ["Private room", "₹1,000 to ₹1,200 a night", "Two rooms, each for 2 to 3 people."],
  ["Bed in the hall", "₹500 per person", "Floor bedding in a wide, comfortable hall. It is shared, so less private."],
  ["Meals", "₹300 to ₹350 per person", "For one or two meals. Food is not included in the stay."],
];

export default function FarmStay() {
  return (
    <section id="farm-stay" className="section bg-pine-50">
      <div className="wrap">
        <p className="eyebrow">Coming later</p>
        <h2 className="section-title">Stay in our home</h2>
        <p className="lead">
          We are building a wooden home with views of the pine forest. It is our family home, not a hotel: come for
          our apples and our village life.
        </p>
        <p className="mt-2 text-mist-700">
          Stays will be for orchard visitors in the fruit season, starting with apples from September to November.
          We suggest one night and two days, so you can pick fruit the next morning. Bookings are not open yet.
        </p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-3">
          {OPTIONS.map(([name, price, text]) => (
            <li key={name} className="card">
              <h3 className="text-lg">{name}</h3>
              <p className="mt-1 font-bold">{price}</p>
              <p className="mt-1 text-sm leading-relaxed text-mist-700">{text}</p>
            </li>
          ))}
        </ul>
        <a
          href={whatsappLink("Hi! Please tell me when farm stays open.")}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-outline mt-6"
        >
          Ask about stays on WhatsApp
        </a>
      </div>
    </section>
  );
}
