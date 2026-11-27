"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useLayoutEffect, useRef, useState } from "react";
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
  const folderButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const firstFile = useRef<HTMLInputElement>(null);
  const lastFolder = useRef<number>(undefined);
  const entries = folder === undefined ? undefined : folder === 2 && replacement === "Cancelled cheque.pdf"
    ? [sampleReplacement, ...sampleFolders[folder]] : sampleFolders[folder];

  useLayoutEffect(() => {
    if (!open) return;
    if (folder !== undefined) {
      firstFile.current?.focus();
    } else if (lastFolder.current !== undefined) {
      folderButtons.current[lastFolder.current]?.focus();
    }
  }, [folder, open]);

  function changeOpen(value: boolean) {
    setOpen(value);
    if (!value) {
      lastFolder.current = undefined;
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
        <Dialog.Content
          className="vendor-desktop"
          data-slot="dialog-content"
          onOpenAutoFocus={(event) => {
            const firstFolder = folderButtons.current[0];
            if (firstFolder) {
              event.preventDefault();
              firstFolder.focus();
            }
          }}
        >
          <header className="vendor-desktop-titlebar">
            <span className="vendor-desktop-monitor" aria-hidden="true" />
            <Dialog.Title>Vendor’s Desktop</Dialog.Title>
            <Dialog.Close asChild>
              <Action className="vendor-desktop-close" secondary aria-label="Close Vendor’s Desktop">
                <span aria-hidden="true">×</span>
              </Action>
            </Dialog.Close>
          </header>
          <div className="vendor-desktop-surface">
            <Dialog.Description>
              {entries
                ? replacement ? "Select a PDF to replace the current document." : "Select the PDFs you want to upload."
                : "Open a folder to browse fictional vendor documents."}
            </Dialog.Description>
            {folder !== undefined && entries ? (
              <section className="vendor-desktop-window">
                <header className="vendor-desktop-location">
                  <Action
                    secondary
                    onClick={() => {
                      setFolder(undefined);
                      setSelected([]);
                    }}
                  >
                    <span aria-hidden="true">←</span> Back to folders
                  </Action>
                  <h3>Vendor {folder + 1}</h3>
                </header>
                <fieldset className="vendor-desktop-files" aria-label={`Vendor ${folder + 1} files`}>
                  {entries.map((entry, index) => (
                    <label className="vendor-desktop-file" key={entry.name}>
                      <input
                        ref={index === 0 ? firstFile : undefined}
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
                      />
                      <span className="vendor-desktop-pdf" aria-hidden="true">PDF</span>
                      <span>{entry.name}</span>
                    </label>
                  ))}
                </fieldset>
              </section>
            ) : (
              <ul className="vendor-desktop-folders" aria-label="Vendor folders">
                {sampleFolders.map((_, index) => (
                  <li key={index}>
                    <button
                      className="vendor-desktop-shortcut"
                      ref={(button) => { folderButtons.current[index] = button; }}
                      onClick={() => {
                        lastFolder.current = index;
                        setFolder(index);
                      }}
                      type="button"
                    >
                      <span className="vendor-desktop-folder" aria-hidden="true" />
                      Vendor {index + 1}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <footer className="vendor-desktop-taskbar">
            <label className="action secondary vendor-desktop-device">
              <span aria-hidden="true">↑</span> Choose files from this device
              <input
                type="file"
                accept={evidenceTypes.join(",")}
                multiple={!replacement}
                onChange={(event) => choose(Array.from(event.target.files ?? []))}
              />
            </label>
            {entries && (
              <div className="vendor-desktop-selection">
                <span role="status">{selected.length} selected</span>
                <Action
                  disabled={!selected.length}
                  onClick={() =>
                    choose(
                      selected.map((index) => {
                        const entry = entries[index];
                        return new File([samplePdf(entry.lines)], entry.name, { type: "application/pdf" });
                      }),
                    )
                  }
                >
                  Use selected files
                </Action>
              </div>
            )}
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
