"use client";

import { Suspense } from "react";
import { KyuJourney } from "@/components/kyu/journey/kyu-journey";

export default function KyuJourneyPage() {
  return (
    <Suspense>
      <KyuJourney />
    </Suspense>
  );
}
