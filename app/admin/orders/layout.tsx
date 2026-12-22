import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: { default: "Orders", template: "%s | Admin" } };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
