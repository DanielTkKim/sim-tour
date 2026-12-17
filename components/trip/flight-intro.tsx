"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

import { Button } from "@/components/ui/button";
import { getCity } from "@/lib/trip/cities";
import { destinationOf, flightHours, flightKm, getOrigin, greatCircle, type City } from "@/lib/trip/origins";

const HOLD_S = 1.2;
const FLIGHT_S = 5.6;
const ZOOM_S = 1.7;
export const INTRO_TOTAL_S = HOLD_S + FLIGHT_S + ZOOM_S;

// 대륙의 대략적인 윤곽(경도, 위도). 장식용 단순 모양이다.
const LAND: [number, number][][] = [
  [[-168, 65], [-156, 71], [-130, 70], [-110, 73], [-95, 72], [-82, 68], [-88, 64], [-94, 59], [-82, 55], [-79, 52], [-77, 58], [-70, 60], [-62, 57], [-56, 52], [-66, 45], [-70, 42], [-76, 38], [-81, 31], [-80, 26], [-83, 29], [-89, 30], [-97, 27], [-97, 22], [-91, 19], [-87, 21], [-88, 16], [-83, 10], [-79, 9], [-86, 12], [-92, 15], [-105, 20], [-112, 29], [-115, 32], [-121, 35], [-124, 40], [-124, 47], [-130, 54], [-138, 59], [-150, 60], [-158, 57], [-165, 54], [-160, 59], [-166, 62]],
  [[-80, 9], [-72, 12], [-62, 10], [-52, 5], [-50, 0], [-35, -5], [-39, -14], [-41, -22], [-48, -26], [-58, -35], [-65, -41], [-66, -48], [-69, -53], [-74, -50], [-73, -40], [-71, -30], [-70, -18], [-76, -14], [-81, -5], [-80, 0], [-78, 7]],
  [[-73, 78], [-60, 82], [-30, 83], [-20, 78], [-22, 70], [-40, 65], [-50, 62], [-53, 68], [-68, 76]],
  [[-9, 37], [-9, 43], [-1, 46], [-4, 48], [2, 51], [8, 54], [10, 56], [14, 54], [21, 55], [24, 59], [30, 60], [30, 70], [40, 68], [55, 68], [70, 73], [90, 76], [110, 77], [130, 72], [160, 70], [180, 68], [180, 65], [170, 60], [160, 55], [156, 51], [150, 59], [140, 55], [135, 43], [130, 42], [129, 35], [126, 35], [125, 40], [121, 40], [122, 31], [120, 25], [110, 20], [108, 16], [109, 11], [105, 9], [100, 13], [100, 5], [104, 1], [100, 3], [98, 8], [98, 16], [94, 17], [92, 22], [87, 21], [80, 15], [78, 8], [73, 16], [72, 21], [67, 25], [57, 25], [56, 27], [49, 30], [50, 26], [52, 24], [56, 26], [60, 22], [55, 17], [44, 12], [43, 15], [39, 21], [35, 28], [34, 31], [36, 36], [28, 36], [26, 41], [22, 40], [20, 40], [18, 43], [13, 45], [12, 44], [16, 41], [16, 38], [12, 42], [9, 44], [3, 43], [0, 39], [-5, 36]],
  [[5, 58], [5, 62], [14, 68], [22, 70], [30, 70], [28, 66], [22, 65], [17, 61], [18, 57], [12, 56], [8, 58]],
  [[-17, 15], [-16, 22], [-10, 30], [-6, 36], [10, 37], [11, 33], [20, 31], [32, 31], [35, 24], [38, 18], [43, 12], [51, 12], [46, 3], [40, -3], [40, -15], [35, -24], [32, -29], [27, -34], [20, -35], [17, -30], [12, -17], [14, -8], [9, -1], [9, 4], [5, 5], [-4, 5], [-8, 4], [-13, 8], [-17, 14]],
  [[114, -22], [122, -18], [130, -12], [137, -12], [142, -11], [146, -19], [153, -26], [151, -34], [146, -39], [140, -38], [135, -35], [131, -31], [124, -33], [115, -34], [114, -26]],
  [[130, 31], [135, 34], [140, 36], [142, 40], [141, 45], [139, 41], [136, 37], [131, 34]],
  [[-5, 50], [1, 51], [2, 53], [-2, 56], [-5, 58], [-6, 55], [-3, 53]],
  [[95, 5], [106, -6], [104, -5], [98, 2]],
  [[109, 1], [117, 7], [119, 1], [116, -4], [110, -3]],
  [[172, -35], [178, -38], [175, -42], [172, -41], [167, -46], [171, -44]],
  [[-180, -72], [180, -72], [180, -90], [-180, -90]],
];

function globeTexture(): THREE.CanvasTexture {
  const W = 2048, H = 1024;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const sea = g.createLinearGradient(0, 0, 0, H);
  sea.addColorStop(0, "#2c6aa3"); sea.addColorStop(0.5, "#2a7db6"); sea.addColorStop(1, "#2c6aa3");
  g.fillStyle = sea; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 1;
  for (let lo = -180; lo <= 180; lo += 30) { const x = ((lo + 180) / 360) * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let la = -60; la <= 60; la += 30) { const y = ((90 - la) / 180) * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  for (const poly of LAND) {
    g.beginPath();
    poly.forEach(([lo, la], i) => { const x = ((lo + 180) / 360) * W, y = ((90 - la) / 180) * H; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.closePath();
    const lat = poly.reduce((a, p) => a + p[1], 0) / poly.length;
    g.fillStyle = lat < -60 ? "#eef3f7" : "#7aa65a"; g.fill();
    g.strokeStyle = "rgba(40,70,30,0.45)"; g.lineWidth = 3; g.stroke();
  }
  // 극지방 눈
  g.fillStyle = "rgba(255,255,255,0.8)";
  g.fillRect(0, 0, W, H * 0.03);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const vec = (lat: number, lon: number, r = 1) => {
  const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)).multiplyScalar(r);
};
const ease = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function label(text: string): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = 384; c.height = 80;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(255,255,255,0.94)"; g.beginPath(); g.roundRect(4, 6, 376, 68, 34); g.fill();
  g.fillStyle = "#2a1f18"; g.font = "600 34px 'Pretendard','Noto Sans KR','Malgun Gothic',sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 192, 42);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, sizeAttenuation: false, toneMapped: false }));
  sp.scale.set(0.2, 0.0417, 1);
  sp.renderOrder = 5;
  return sp;
}

function buildPlane(): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.4, metalness: 0.2 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 3.2, 6, 14), white); body.rotation.x = Math.PI / 2; g.add(body);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 1.2), white); wing.position.set(0, -0.1, -0.2); wing.rotation.y = 0; g.add(wing);
  for (const x of [-1.1, 1.1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.8, 10), red); e.rotation.x = Math.PI / 2; e.position.set(x * 1.6, -0.35, 0.1); g.add(e); }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 0.9), red); tail.position.set(0, 0.7, -1.9); g.add(tail);
  const hs = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.6), white); hs.position.set(0, 0.2, -1.9); g.add(hs);
  g.scale.setScalar(0.022);
  return g;
}

export function FlightIntro({ originId, cityId, onDone }: { originId: string; cityId: string; onDone: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });
  const origin = getOrigin(originId);
  const dest = destinationOf(cityId);
  const km = Math.round(flightKm(origin, dest) / 10) * 10;
  const hours = Math.round(flightHours(origin, dest));

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const o: City = getOrigin(originId);
    const DESTINATION = destinationOf(cityId);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.domElement.className = "absolute inset-0 size-full";
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 200);

    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.position.set(5, 3, 6); scene.add(sun);

    const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshStandardMaterial({ map: globeTexture(), roughness: 0.85 }));
    scene.add(globe);
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.07, 64, 48), new THREE.MeshBasicMaterial({ color: 0x7fc0ff, transparent: true, opacity: 0.14, side: THREE.BackSide })));

    const star = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(40 + Math.random() * 20);
      star.set([v.x, v.y, v.z], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(star, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, sizeAttenuation: true })));

    const alt = (t: number) => 1.004 + 0.07 * Math.pow(Math.sin(Math.PI * t), 0.75);
    const at = (t: number) => { const p = greatCircle(o, DESTINATION, t); return vec(p.lat, p.lon, alt(t)); };

    // 경로 점선
    const N = 90;
    const dotGeo = new THREE.SphereGeometry(0.0065, 8, 6);
    const dots = new THREE.InstancedMesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), N);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < N; i++) { m4.makeTranslation(...at(i / (N - 1)).toArray()); dots.setMatrixAt(i, m4); dots.setColorAt(i, new THREE.Color(0xffffff)); }
    scene.add(dots);

    // 핀과 이름표
    const pin = (c: City, name: string) => {
      const p = vec(c.lat, c.lon, 1.0);
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 10), new THREE.MeshBasicMaterial({ color: 0xe8571a, toneMapped: false }));
      m.position.copy(p); scene.add(m);
      const l = label(name); l.position.copy(p.clone().multiplyScalar(1.09)); scene.add(l);
    };
    pin(o, o.name); pin(DESTINATION, DESTINATION.name);

    const plane = buildPlane(); scene.add(plane);
    const midDir = greatCircle(o, DESTINATION, 0.5);
    const mid = vec(midDir.lat, midDir.lon).normalize();
    const destDir = vec(DESTINATION.lat, DESTINATION.lon).normalize();
    const camDir = vec(o.lat, o.lon).normalize();
    const up = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const white = new THREE.Color(0xffffff), orange = new THREE.Color(0xe8571a);
    let lastDots = -1;

    const resize = () => {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    let raf = 0, finished = false;
    const start = performance.now();
    let prev = start;
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
      const time = (now - start) / 1000;
      const f = clamp01((time - HOLD_S) / FLIGHT_S);
      const tf = ease(f);
      const z = clamp01((time - HOLD_S - FLIGHT_S) / ZOOM_S);

      const p = at(tf);
      const q = at(Math.min(1, tf + 0.01));
      plane.position.copy(p);
      up.copy(p).normalize();
      plane.up.copy(up);
      plane.lookAt(q.x === p.x && q.y === p.y ? p.clone().add(new THREE.Vector3(0, 0, 1)) : q);
      plane.visible = true;

      // 카메라: 처음엔 출발지, 비행 중엔 경로 중간 쪽, 끝에서 도착 도시로 다가간다
      const target = tmp.copy(camDir).lerp(mid, ease(clamp01(time / (HOLD_S + 1.5)))).lerp(p.clone().normalize(), 0.45 * f);
      if (z > 0) target.lerp(destDir, ease(z));
      camDir.lerp(target.normalize(), 1 - Math.exp(-4 * dt)).normalize();
      const dist = 3.7 - 0.5 * ease(f) - 1.55 * ease(z);
      camera.position.copy(camDir).multiplyScalar(dist);
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 0, 0);

      const done = Math.floor(f * (N - 1));
      if (done !== lastDots) {
        lastDots = done;
        for (let i = 0; i < N; i++) dots.setColorAt(i, i <= done ? orange : white);
        if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
      }
      globe.rotation.y = 0;
      renderer.render(scene, camera);
      if (time >= INTRO_TOTAL_S && !finished) { finished = true; doneRef.current(); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      finished = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      scene.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [originId, cityId]);

  return (
    <div className="absolute inset-0 z-30 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-800" role="region" aria-label="출발 영상">
      <div ref={host} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-x-0 top-6 flex flex-col items-center gap-1 text-center text-white">
        <div className="text-lg font-semibold">✈ {origin.name} → {getCity(cityId).name}</div>
        <div className="text-sm text-white/80">약 {km.toLocaleString("ko-KR")}km · 비행 약 {hours}시간</div>
      </div>
      <div className="absolute right-3 top-3">
        <Button size="sm" variant="secondary" onClick={onDone}>건너뛰기</Button>
      </div>
    </div>
  );
}
