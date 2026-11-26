"use client";
import * as THREE from "three";
import { documentDrawing, drawingHeight, drawingWidth } from "./stack-geometry";

function strokeGeometry(points: THREE.Vector2[], width: number) {
  const vertices: number[] = [];
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index];
    const offset = new THREE.Vector2(a.y - b.y, b.x - a.x).setLength(width / 2);
    const left = a.clone().add(offset), right = a.clone().sub(offset);
    const endLeft = b.clone().add(offset), endRight = b.clone().sub(offset);
    for (const point of [left, right, endLeft, endLeft, right, endRight])
      vertices.push(point.x, point.y, 0);
  }
  return new THREE.BufferGeometry().setAttribute("position",
    new THREE.Float32BufferAttribute(vertices, 3));
}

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
  const camera = new THREE.OrthographicCamera(0, drawingWidth, 0, drawingHeight, 0.1, 100);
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
          opacity: stroke.opacity ?? 1,
          transparent: stroke.opacity !== undefined,
          depthWrite: stroke.opacity === undefined,
        });
        resources.push(geometry, material);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.z = stroke.layer;
        scene.add(mesh);
      }
      if (stroke.color) {
        const geometry = strokeGeometry(points, stroke.layer === 0 ? 0.7 : 1.45);
        const material = new THREE.MeshBasicMaterial({ color: stroke.color, side: THREE.DoubleSide });
        resources.push(geometry, material);
        const line = new THREE.Mesh(geometry, material);
        line.position.z = stroke.layer + 0.2;
        scene.add(line);
      }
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
