import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SoundVault | Game Audio Asset Manager",
  description: "Organize, preview and manage audio assets for game development projects.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
