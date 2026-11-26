"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { evidenceTypes } from "@/lib/intake-model";
import { sampleFolders, samplePdf, sampleReplacement } from "@/lib/sample-evidence";
import { Action } from "./ui";

export function VendorDesktop({
  addFiles,
  disabled,
  replacement,
  secondary,
}: {
  addFiles: (files: File[]) => void;
  disabled: boolean;
  replacement?: string;
  secondary?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [folder, setFolder] = useState<number>();
  const [selected, setSelected] = useState<number[]>([]);
  const entries = folder === undefined ? undefined : folder === 2 && replacement === "Cancelled cheque.pdf"
    ? [sampleReplacement, ...sampleFolders[folder]] : sampleFolders[folder];

  function changeOpen(value: boolean) {
    setOpen(value);
    if (!value) {
      setFolder(undefined);
      setSelected([]);
    }
  }

  function choose(files: File[]) {
    if (!files.length) return;
    changeOpen(false);
    addFiles(files);
  }

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>
        <Action
          secondary={secondary}
          aria-disabled={disabled}
          aria-label={replacement ? `Replace document: ${replacement}` : undefined}
          onClick={(event) => {
            if (disabled) event.preventDefault();
          }}
        >
          {replacement ? "Replace document" : "Upload Document"}
        </Action>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="intake-overlay" data-slot="dialog-overlay" />
        <Dialog.Content className="intake-dialog" data-slot="dialog-content">
          <header className="intake-heading">
            <Dialog.Title>Vendor’s Desktop</Dialog.Title>
            <Dialog.Close asChild>
              <Action secondary aria-label="Close Vendor’s Desktop">
                Close
              </Action>
            </Dialog.Close>
          </header>
          <Dialog.Description>
            Choose fictional evidence from a vendor folder or add your own demo
            files.
          </Dialog.Description>
          {entries ? (
            <>
              <Action
                secondary
                onClick={() => {
                  setFolder(undefined);
                  setSelected([]);
                }}
              >
                Back to folders
              </Action>
              <fieldset className="intake-file-picker">
                <legend>Vendor {(folder ?? 0) + 1}</legend>
                {entries.map((entry, index) => (
                  <label key={entry.name}>
                    <input
                      type={replacement ? "radio" : "checkbox"}
                      name={replacement ? "replacement" : undefined}
                      checked={selected.includes(index)}
                      onChange={(event) =>
                        setSelected(
                          event.target.checked
                            ? replacement ? [index] : [...selected, index]
                            : selected.filter((item) => item !== index),
                        )
                      }
                    />{" "}
                    {entry.name}
                  </label>
                ))}
              </fieldset>
              <Action
                disabled={!selected.length}
                onClick={() =>
                  choose(
                    selected.map(
                      (index) =>
                        new File(
                          [samplePdf(entries[index].lines)],
                          entries[index].name,
                          { type: "application/pdf" },
                        ),
                    ),
                  )
                }
              >
                Use selected files
              </Action>
            </>
          ) : (
            <div className="intake-folders" aria-label="Vendor folders">
              {sampleFolders.map((_, index) => (
                <Action key={index} secondary onClick={() => setFolder(index)}>
                  Vendor {index + 1}
                </Action>
              ))}
            </div>
          )}
          <label className="intake-local-file">
            Choose files from this device
            <input
              type="file"
              accept={evidenceTypes.join(",")}
              multiple={!replacement}
              onChange={(event) => choose(Array.from(event.target.files ?? []))}
            />
          </label>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
