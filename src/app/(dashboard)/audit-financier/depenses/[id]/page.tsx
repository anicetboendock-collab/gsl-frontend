"use client";

import { useParams } from "next/navigation";
import { ExpenseDetailView } from "@/components/finance/expense-detail";

export default function ExpenseDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <ExpenseDetailView id={id} backHref="/audit-financier/depenses" />;
}
