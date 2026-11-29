import type { Metadata } from "next";
import { GclCalendar } from "@/components/dcl/gcl";

export const metadata: Metadata = { title: "Planning annuel · Foi et Prospérité" };

export default function GclCalendarPage() {
  return <GclCalendar />;
}
