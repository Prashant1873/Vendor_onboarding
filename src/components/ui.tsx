"use client";
import Link from "next/link";
import { Slot } from "@radix-ui/react-slot";
import * as Collapsible from "@radix-ui/react-collapsible";
import * as Select from "@radix-ui/react-select";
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

export function StatusBadge({
  tone,
  children,
}: {
  tone: "approved" | "pending" | "rejected" | "progress";
  children: ReactNode;
}) {
  const icon = { approved: "✓", pending: "◷", rejected: "!", progress: "◌" }[tone];
  return <span className="status-badge" data-slot="badge" data-tone={tone}>
    <span aria-hidden="true" data-glyph={icon} />{children}
  </span>;
}

export function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Collapsible.Root className="disclosure" data-slot="collapsible">
      <Collapsible.Trigger className="disclosure-trigger">{label}</Collapsible.Trigger>
      <Collapsible.Content className="intake-block">{children}</Collapsible.Content>
    </Collapsible.Root>
  );
}

export function SelectField({ id, value, onChange, options, disabled }: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<readonly [string, string]>;
  disabled?: boolean;
}) {
  return (
    <Select.Root value={value} onValueChange={onChange} disabled={disabled}>
      <Select.Trigger id={id} className="select-trigger" data-slot="select-trigger">
        <Select.Value placeholder="Choose an option" />
        <Select.Icon aria-hidden="true">⌄</Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="select-content" position="popper" sideOffset={4}>
          <Select.Viewport>
            {options.map(([key, label]) => (
              <Select.Item className="select-item" key={key} value={key}>
                <Select.ItemText>{label}</Select.ItemText>
                <Select.ItemIndicator aria-hidden="true">✓</Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

export function IntakeSteps({ active }: { active: "upload" | "review" | "decision" }) {
  return (
    <ol className="intake-steps" aria-label="Application progress">
      {([["upload", "Upload documents"], ["review", "Review details"], ["decision", "Decision"]] as const)
        .map(([step, label]) => <li key={step} aria-current={active === step ? "step" : undefined}>{label}</li>)}
    </ol>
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
