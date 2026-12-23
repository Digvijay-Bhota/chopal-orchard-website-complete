const STEPS = [
  ["Choose a box", "5 kg or 10 kg. Enter your pincode to see delivery and the total before you pay."],
  ["Pay online", "Payment is handled by Razorpay."],
  ["We send it", "We pack your box at our orchard and send it straight to your home."],
  ["Follow it", "Check your order with your order number and phone."],
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="section bg-white">
      <div className="wrap">
        <p className="eyebrow">Delivery</p>
        <h2 className="section-title">How it reaches you</h2>
        <p className="lead">
          An apple often goes to the mandi, then into cold store and through many hands, and is old by the time it
          reaches you. We want you to get ours straight from the farm.
        </p>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, text], index) => (
            <li key={title} className="card">
              <span
                aria-hidden
                className="flex h-9 w-9 items-center justify-center rounded-full bg-ruby-700 font-bold text-white"
              >
                {index + 1}
              </span>
              <h3 className="mt-4 text-lg">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-mist-700">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
