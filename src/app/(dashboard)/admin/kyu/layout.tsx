"use client";

import type { ReactNode } from "react";
import { KyuAdminTabs } from "@/components/kyu/admin/kyu-admin";

export default function AdminKyuLayout({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-6">
      <KyuAdminTabs />
      {children}
    </div>
  );
}
