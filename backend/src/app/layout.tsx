import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Item Scanner",
  description: "Inventory and Item Master Management System",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
