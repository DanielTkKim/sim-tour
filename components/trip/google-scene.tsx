"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import * as THREE from "three";

import { uniquePlaces, type SceneFrame, type SceneHandle, type SceneStatus } from "@/components/trip/model-scene";
import { getCity } from "@/lib/trip/cities";
import { MODES } from "@/lib/trip/places";
import type { Timeline } from "@/lib/trip/timeline";
import { REAL_M_PER_WORLD, toWorld } from "@/lib/trip/world";

interface Props {
  timeline: Timeline;
  onStatus: (s: SceneStatus) => void;
  ref?: Ref<SceneHandle>;
}

const DRACO_PATH = "https://www.gstatic.com/draco/versioned/decoders/1.5.7/";
const ORANGE = 0xe8571a;
const AZIMUTH = 0.5;
const ELEVATION = 0.75;
const DIST_MIN = 6;
const DIST_MAX = 400;
const DIST_START = 38;

function textSprite(text: string, big = false): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = big ? 128 : 512; c.height = big ? 128 : 96;
  const g = c.getContext("2d")!;
  if (big) {
    g.fillStyle = "rgba(255,255,255,0.95)"; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
    g.font = "72px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 64, 70);
  } else {
    g.fillStyle = "rgba(255,255,255,0.95)"; g.beginPath(); g.roundRect(6, 8, 500, 80, 40); g.fill();
    g.fillStyle = "#2a1f18"; g.font = "600 38px 'Pretendard','Noto Sans KR','Malgun Gothic',sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 256, 50);
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, sizeAttenuation: false, toneMapped: false }));
  sp.scale.set(big ? 0.06 : 0.22, big ? 0.06 : 0.0413, 1);
  sp.renderOrder = 10;
  return sp;
}

/** 실제 Google Photorealistic 3D Tiles 위에 일정 경로와 현재 위치를 그린다 */
export function GoogleScene({ timeline, onStatus, ref }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const apiRef = useRef<SceneHandle>({ update: () => {}, resetView: () => {} });
  const onStatusRef = useRef(onStatus);
  useEffect(() => {
    onStatusRef.current = onStatus;
  });
  useImperativeHandle(ref, () => ({
    update: (f: SceneFrame) => apiRef.current.update(f),
    resetView: () => apiRef.current.resetView(),
  }), []);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
    if (!key) {
      onStatusRef.current({ kind: "error", message: "실제 지도 모드는 NEXT_PUBLIC_GOOGLE_MAPS_KEY 환경 변수가 있어야 합니다. 키를 설정한 뒤 개발 서버를 다시 시작해 주세요." });
      return;
    }
    let disposed = false;
    let raf = 0;
    const cleanups: (() => void)[] = [];

    (async () => {
      try {
        const [{ TilesRenderer }, plugins, { DRACOLoader }] = await Promise.all([
          import("3d-tiles-renderer"),
          import("3d-tiles-renderer/plugins"),
          import("three/examples/jsm/loaders/DRACOLoader.js"),
        ]);
        if (disposed) return;
        const places = uniquePlaces(timeline);
        const city = getCity(places[0].city);

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        renderer.domElement.className = "absolute inset-0 size-full";
        el.appendChild(renderer.domElement);
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0xbcd7ee);
        const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 6000);
        const wrap = new THREE.Group();
        wrap.scale.setScalar(1 / REAL_M_PER_WORLD);
        scene.add(wrap);

        const draco = new DRACOLoader().setDecoderPath(DRACO_PATH);
        const tiles = new TilesRenderer();
        tiles.registerPlugin(new plugins.GoogleCloudAuthPlugin({ apiToken: key, autoRefreshToken: true }));
        tiles.registerPlugin(new plugins.GLTFExtensionsPlugin({ dracoLoader: draco }));
        tiles.registerPlugin(new plugins.TileCompressionPlugin());
        tiles.registerPlugin(new plugins.UpdateOnChangePlugin());
        tiles.registerPlugin(new plugins.ReorientationPlugin({
          lat: (city.center.lat * Math.PI) / 180, lon: (city.center.lon * Math.PI) / 180, height: city.groundM, recenter: true,
        }));
        tiles.setCamera(camera);
        wrap.add(tiles.group);

        let failed = false;
        let readyReported = false;
        tiles.addEventListener("load-error", (e: unknown) => {
          if (failed || disposed) return;
          const err = (e as { error?: { message?: string } }).error;
          failed = true;
          onStatusRef.current({ kind: "error", message: `Google 3D 타일을 불러오지 못했습니다. 키와 Map Tiles API 설정을 확인해 주세요. (${err?.message ?? "오류"})` });
        });
        tiles.addEventListener("load-model", () => {
          if (!readyReported && !failed) { readyReported = true; onStatusRef.current({ kind: "ready" }); }
        });

        // 장소 표지와 경로 (월드 단위: 20m = 1)
        const overlay = new THREE.Group();
        scene.add(overlay);
        const Y = 6;
        for (const [i, p] of places.entries()) {
          const w = toWorld(p);
          const pin = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.2, 12), new THREE.MeshBasicMaterial({ color: ORANGE, depthTest: false, toneMapped: false }));
          pin.rotation.x = Math.PI; pin.position.set(w.x, Y + 1, w.z); pin.renderOrder = 9;
          overlay.add(pin);
          const lab = textSprite(`${i + 1}. ${p.name}`);
          lab.position.set(w.x, Y + 4, w.z);
          overlay.add(lab);
        }
        const pts: THREE.Vector3[] = [];
        for (const s of timeline.segments) {
          if (s.kind !== "move") continue;
          const a = toWorld(s.from), b = toWorld(s.to);
          if (!pts.length) pts.push(new THREE.Vector3(a.x, Y, a.z));
          pts.push(new THREE.Vector3(b.x, Y, b.z));
        }
        if (pts.length > 1) {
          const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.05);
          const tube = new THREE.Mesh(
            new THREE.TubeGeometry(curve, pts.length * 12, 0.14, 6, false),
            new THREE.MeshBasicMaterial({ color: ORANGE, depthTest: false, transparent: true, opacity: 0.85, toneMapped: false }),
          );
          tube.renderOrder = 8;
          overlay.add(tube);
        }
        const me = new THREE.Group();
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), new THREE.MeshBasicMaterial({ color: 0x1d6fe8, depthTest: false, toneMapped: false }));
        dot.renderOrder = 11;
        me.add(dot);
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.8, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, side: THREE.DoubleSide, toneMapped: false }));
        ring.rotation.x = -Math.PI / 2; ring.renderOrder = 11;
        me.add(ring);
        let badge = textSprite("🚶", true); badge.position.y = 1.8; me.add(badge);
        let badgeMode = "walk";
        overlay.add(me);

        // 카메라: 현재 위치를 따라가며 드래그로 회전, 휠로 확대·축소
        const cam = { dist: DIST_START, az: AZIMUTH, el: ELEVATION };
        const target = new THREE.Vector3();
        let first = true;
        const cv = renderer.domElement;
        let dragging = false, lx = 0, ly = 0;
        const onDown = (e: PointerEvent) => { dragging = true; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId); };
        const onUp = (e: PointerEvent) => { dragging = false; if (cv.hasPointerCapture(e.pointerId)) cv.releasePointerCapture(e.pointerId); };
        const onMove = (e: PointerEvent) => {
          if (!dragging) return;
          cam.az -= (e.clientX - lx) * 0.006;
          cam.el = Math.max(0.15, Math.min(1.5, cam.el + (e.clientY - ly) * 0.005));
          lx = e.clientX; ly = e.clientY;
        };
        const onWheel = (e: WheelEvent) => { e.preventDefault(); cam.dist = Math.max(DIST_MIN, Math.min(DIST_MAX, cam.dist * Math.exp(e.deltaY * 0.0012))); };
        const reset = () => { cam.dist = DIST_START; cam.az = AZIMUTH; cam.el = ELEVATION; };
        cv.addEventListener("pointerdown", onDown); cv.addEventListener("pointerup", onUp); cv.addEventListener("pointermove", onMove);
        cv.addEventListener("wheel", onWheel, { passive: false }); cv.addEventListener("dblclick", reset);
        cv.addEventListener("contextmenu", (e) => e.preventDefault());
        cleanups.push(() => {
          cv.removeEventListener("pointerdown", onDown); cv.removeEventListener("pointerup", onUp); cv.removeEventListener("pointermove", onMove);
          cv.removeEventListener("wheel", onWheel); cv.removeEventListener("dblclick", reset);
        });

        const resize = () => {
          const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
          renderer.setSize(w, h, false);
          camera.aspect = w / h; camera.updateProjectionMatrix();
          tiles.setResolutionFromRenderer(camera, renderer);
        };
        const ro = new ResizeObserver(resize); ro.observe(el); resize();
        cleanups.push(() => ro.disconnect());

        let lastFrame: SceneFrame | null = null;
        apiRef.current = {
          resetView: reset,
          update: (f) => { lastFrame = f; },
        };

        const render = () => {
          raf = requestAnimationFrame(render);
          if (document.hidden) return;
          if (lastFrame) {
            const s = lastFrame.state;
            const wx = s.x / REAL_M_PER_WORLD, wz = -s.y / REAL_M_PER_WORLD;
            me.position.set(wx, Y, wz);
            const mode = s.segment.kind === "move" ? s.segment.mode! : "walk";
            if (mode !== badgeMode) {
              me.remove(badge); (badge.material as THREE.SpriteMaterial).map?.dispose(); badge.material.dispose();
              badge = textSprite(mode === "walk" && s.segment.kind === "stay" ? "📍" : MODES[mode].icon, true); badge.position.y = 1.8; me.add(badge);
              badgeMode = mode;
            }
            if (first) { target.set(wx, 0, wz); first = false; } else target.lerp(new THREE.Vector3(wx, 0, wz), 0.12);
            const sc = Math.max(1, cam.dist / 30);
            me.scale.setScalar(sc);
          }
          camera.position.set(
            target.x - Math.sin(cam.az) * cam.dist * Math.cos(cam.el),
            cam.dist * Math.sin(cam.el),
            target.z - Math.cos(cam.az) * cam.dist * Math.cos(cam.el),
          );
          camera.lookAt(target);
          camera.updateMatrixWorld();
          tiles.update();
          renderer.render(scene, camera);
        };
        raf = requestAnimationFrame(render);

        cleanups.push(() => {
          cancelAnimationFrame(raf);
          tiles.dispose();
          draco.dispose();
          renderer.dispose();
          renderer.domElement.remove();
        });
      } catch (err) {
        if (!disposed) onStatusRef.current({ kind: "error", message: `실제 지도를 준비하지 못했습니다. (${err instanceof Error ? err.message : "오류"})` });
      }
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cleanups.forEach((c) => c());
    };
  }, [timeline]);

  return (
    <div ref={host} className="absolute inset-0" role="img" aria-label="Google 실제 지도 3D 장면">
      <div className="pointer-events-none absolute bottom-24 left-3 rounded bg-black/55 px-2 py-0.5 text-[11px] text-white">Map data © Google</div>
    </div>
  );
}
