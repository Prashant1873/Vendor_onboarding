"use client";
import Link from "next/link";
import { Slot } from "@radix-ui/react-slot";
import { useState, type ComponentProps, type ReactNode } from "react";

export function Action({
  asChild,
  secondary,
  children,
  ...props
}: ComponentProps<"button"> & { asChild?: boolean; secondary?: boolean }) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      {...props}
      className={"action" + (secondary ? " secondary" : "")}
    >
      {children}
    </Component>
  );
}
export function Alert({ children }: { children: ReactNode }) {
  return (
    <div className="alert" role="alert">
      {children}
    </div>
  );
}
export function Brand() {
  return (
    <span className="brand" aria-label="PS-2 Vendor Onboarding">
      <span className="mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>{" "}
      PS-2
    </span>
  );
}
export function WorkspaceShell({
  workspace,
  children,
}: {
  workspace: "vendor" | "procurement";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="workspace">
      <header className="bar">
        <Link href="/" aria-label="PS-2 home">
          <Brand />
        </Link>
        <button
          className="menu"
          aria-expanded={open}
          aria-controls="workspace-nav"
          onClick={() => setOpen(!open)}
        >
          Workspace navigation
        </button>
      </header>
      <nav
        id="workspace-nav"
        aria-label="Workspaces"
        className={open ? "rail open" : "rail"}
      >
        <Link
          href="/vendor"
          aria-current={workspace === "vendor" ? "page" : undefined}
        >
          Vendor Portal
        </Link>
        <Link
          href="/procurement"
          aria-current={workspace === "procurement" ? "page" : undefined}
        >
          Procurement Workspace
        </Link>
      </nav>
      <main className="work-main">
        <h1>
          {workspace === "vendor" ? "Vendor Portal" : "Procurement Workspace"}
        </h1>
        <section className="panel">{children}</section>
      </main>
    </div>
  );
}
