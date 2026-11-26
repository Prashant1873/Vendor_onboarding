import Link from "next/link";
import { Action, Brand } from "@/components/ui";
import { DocumentStack } from "@/components/document-stack";
import { ThemeToggle } from "@/components/theme-toggle";
export default function HomePage() {
  return (
    <div className="welcome">
      <header className="welcome-header">
        <Brand />
        <ThemeToggle />
      </header>
      <main className="hero">
        <div className="hero-copy">
          <h1>Vendor onboarding</h1>
          <p className="hero-description">
            Submit vendor documents and see the evidence behind each decision.
          </p>
          <div className="hero-actions">
            <Action asChild>
              <Link href="/vendor">Open Vendor Portal</Link>
            </Action>
            <Action secondary asChild>
              <Link href="/procurement">Open Procurement Workspace</Link>
            </Action>
          </div>
          <p className="hero-note">
            No sign-in needed. Both workspaces share this browser’s demo.
          </p>
        </div>
        <DocumentStack />
      </main>
    </div>
  );
}
