"use client";
import Link from "next/link";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { useState, type ComponentProps, type ReactNode } from "react";

const actionVariants = cva("action", {
  variants: { secondary: { true: "secondary" } },
});

export function Action({
  asChild,
  secondary,
  children,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { asChild?: boolean; secondary?: boolean }) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      {...props}
      type={asChild ? undefined : type}
      data-slot="button"
      className={actionVariants({ secondary, className })}
    >
      {children}
    </Component>
  );
}
export function Alert({ children }: { children: ReactNode }) {
  return (
    <div data-slot="alert" className="alert" role="alert">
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
          type="button"
          className="menu"
          aria-expanded={open}
          aria-controls="workspace-nav"
          onClick={() => setOpen((expanded) => !expanded)}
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
