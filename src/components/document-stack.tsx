"use client";
import Image from "next/image";
import { useEffect, useRef } from "react";
export function DocumentStack() {
  const region = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = region.current!;
    const media = matchMedia(
      "(min-width:1024px) and (prefers-reduced-motion:no-preference)",
    );
    let generation = 0,
      dispose: (() => void) | undefined;
    async function update() {
      const current = ++generation;
      dispose?.();
      dispose = undefined;
      if (!media.matches) return;
      const canvas = document.createElement("canvas");
      try {
        const context = canvas.getContext("webgl2", {
          alpha: true,
          antialias: true,
        });
        if (!context) return;
        dispose = () =>
          context.getExtension("WEBGL_lose_context")?.loseContext();
        const { WireframeObject } = await import("./wireframe-object");
        if (current !== generation) return;
        const release = dispose;
        const stop = WireframeObject(host, canvas, context);
        dispose = () => {
          stop();
          release?.();
        };
      } catch {
        if (current === generation) {
          dispose?.();
          delete host.dataset.live;
        }
      }
    }
    void update();
    media.addEventListener("change", update);
    return () => {
      generation++;
      media.removeEventListener("change", update);
      dispose?.();
    };
  }, []);
  return (
    <div ref={region} className="document-stack" aria-hidden="true">
      <Image
        unoptimized
        priority
        src="/document-stack.webp"
        alt=""
        fill
        sizes="(min-width:1024px) 46vw, 100vw"
      />
    </div>
  );
}
