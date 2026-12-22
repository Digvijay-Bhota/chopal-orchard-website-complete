"use client";

import { useEffect, useState } from "react";

/** One line of weather, shown only when the API has real data. */
export default function Weather() {
  const [weather, setWeather] = useState<{ temperature: number; condition: string } | null>(null);

  useEffect(() => {
    fetch("/api/weather", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(setWeather)
      .catch(() => setWeather(null));
  }, []);

  if (!weather) return null;
  return (
    <p className="badge mt-4 bg-white">
      Chopal now: {weather.temperature}°C, {weather.condition}
    </p>
  );
}
