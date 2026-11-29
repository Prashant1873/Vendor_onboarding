"use client";
import Link from "next/link";
import { Slot } from "@radix-ui/react-slot";
import * as Collapsible from "@radix-ui/react-collapsible";
import * as Select from "@radix-ui/react-select";
import { cva } from "class-variance-authority";
import { useState, type ComponentProps, type ReactNode } from "react";
import { ThemeToggle } from "./theme-toggle";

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

const statusIcons = {
  approved: "M5 12l4 4L19 6",
  pending: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  rejected: "M12 8v4m0 4h.01m8.99-4a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  progress: "M3 12h4l3-7 4 14 3-7h4",
};

function ControlIcon({ path }: { path: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>;
}

export function StatusBadge({
  tone,
  children,
}: {
  tone: "approved" | "pending" | "rejected" | "progress";
  children: ReactNode;
}) {
  return <span className="status-badge" data-slot="badge" data-tone={tone}>
    <ControlIcon path={statusIcons[tone]} />{children}
  </span>;
}

export function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Collapsible.Root className="disclosure" data-slot="collapsible">
      <Collapsible.Trigger className="disclosure-trigger">
        <ControlIcon path="m9 6 6 6-6 6" />{label}
      </Collapsible.Trigger>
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
        <Select.Icon><ControlIcon path="m6 9 6 6 6-6" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="select-content" position="popper" sideOffset={4}>
          <Select.Viewport>
            {options.map(([key, label]) => (
              <Select.Item className="select-item" key={key} value={key}>
                <Select.ItemText>{label}</Select.ItemText>
                <Select.ItemIndicator><ControlIcon path={statusIcons.approved} /></Select.ItemIndicator>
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
        .map(([step, label], index) => <li key={step} aria-current={active === step ? "step" : undefined}>
          <span className="step-number" data-step={index + 1} aria-hidden="true" />
          <span>{label}</span>
        </li>)}
    </ol>
  );
}
export function Brand() {
  return (
    <span className="brand">
      <svg className="mark" aria-hidden="true" viewBox="0 2 32 29" width="30" height="25">
        <path d="M6.5 10.5 25.5 4v11l-19 6.5zm0 4 19-6.5v11l-19 6.5zm0 4 19-6.5v11l-19 6.5z"
          strokeWidth="1.75" strokeLinejoin="round" />
      </svg>
      Talos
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
    <div className="workspace" data-workspace={workspace}>
      <header className="bar">
        <Link href="/" aria-label="Talos home">
          <Brand />
        </Link>
        <div className="bar-actions">
          <button
            type="button"
            className="menu"
            aria-label="Workspace navigation"
            aria-expanded={open}
            aria-controls="workspace-nav"
            onClick={() => setOpen((expanded) => !expanded)}
          >
            Menu
          </button>
          <ThemeToggle />
        </div>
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
