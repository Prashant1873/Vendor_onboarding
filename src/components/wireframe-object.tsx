"use client";
import * as THREE from "three";
import { documentDrawing } from "./stack-geometry";

// Canvas UI Wireframe Object adaptation: orthographic edges and a single settling pass.
export function WireframeObject(
  host: HTMLElement,
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: true,
  });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 600, 0, 508, 0.1, 100);
  camera.position.z = 40;
  const resources: { dispose(): void }[] = [];
  let frame = 0,
    visible = false,
    elapsed = 0,
    previous = 0,
    disposed = false;
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    resize.disconnect();
    intersection.disconnect();
    document.removeEventListener("visibilitychange", schedule);
    canvas.removeEventListener("webglcontextlost", cleanup);
    delete host.dataset.live;
    resources.forEach((resource) => resource.dispose());
    renderer.dispose();
    canvas.remove();
  };
  function draw(now: number) {
    frame = 0;
    if (disposed || !visible || document.hidden) {
      previous = 0;
      return;
    }
    try {
      if (previous)
        elapsed = Math.min(650, elapsed + Math.min(50, now - previous));
      previous = now;
      scene.position.y = 8 * (1 - elapsed / 650) ** 3;
      renderer.render(scene, camera);
      host.dataset.live = "true";
      if (elapsed < 650) frame = requestAnimationFrame(draw);
    } catch {
      cleanup();
    }
  }
  function schedule() {
    if (!visible || document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
      return;
    }
    if (!disposed && !frame) frame = requestAnimationFrame(draw);
  }
  const resize = new ResizeObserver(() => {
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    schedule();
  });
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  });
  try {
    for (const stroke of documentDrawing()) {
      const points = stroke.points.map(([x, y]) => new THREE.Vector2(x, y));
      if (stroke.fill) {
        const geometry = new THREE.ShapeGeometry(new THREE.Shape(points));
        const material = new THREE.MeshBasicMaterial({
          color: stroke.fill,
          side: THREE.DoubleSide,
        });
        resources.push(geometry, material);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.z = stroke.layer;
        scene.add(mesh);
      }
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      const material = new THREE.LineBasicMaterial({ color: stroke.color });
      resources.push(geometry, material);
      const line = new THREE.Line(geometry, material);
      line.position.z = stroke.layer + 0.2;
      scene.add(line);
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    host.append(canvas);
    resize.observe(host);
    intersection.observe(host);
    document.addEventListener("visibilitychange", schedule);
    canvas.addEventListener("webglcontextlost", cleanup, { once: true });
  } catch (error) {
    cleanup();
    throw error;
  }
  return cleanup;
}
