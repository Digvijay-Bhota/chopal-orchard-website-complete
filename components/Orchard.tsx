import TraceabilityLookup from "@/components/TraceabilityLookup";
import Weather from "@/components/Weather";

export default function Orchard() {
  return (
    <section id="orchard" className="section bg-pine-50">
      <div className="wrap grid items-start gap-8 md:grid-cols-2">
        <div>
          <p className="eyebrow">The orchard</p>
          <h2 className="section-title">Grown in Chopal</h2>
          <p className="lead">
            Our orchard is in Chopal, in the Shimla district of Himachal Pradesh.
          </p>
          <Weather />
        </div>
        <TraceabilityLookup />
      </div>
    </section>
  );
}
