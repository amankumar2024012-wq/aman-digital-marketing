import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  TrendingUp,
  Search,
  Layers,
  Sparkles,
  Mail,
  BarChart3,
  ArrowUpRight,
  ArrowUp,
  ArrowRight,
  Sun,
  Moon,
  Menu,
  X,
  CheckCircle2,
  Sliders,
  Quote,
  Globe,
  ShieldCheck,
  Zap,
  ChevronRight,
  Send,
  Loader2,
  AlertTriangle,
  Compass,
  Target,
  Rocket,
  Activity,
} from 'lucide-react';
import { flushSync } from 'react-dom';

// ============================================================================
// EMAIL SETUP (FormSubmit.co) — no API key needed
// ============================================================================
const CONTACT_EMAIL = 'amankumar2024012@gmail.com';
const FORM_ENDPOINT =
  import.meta.env?.VITE_FORM_ENDPOINT || `https://formsubmit.co/ajax/${CONTACT_EMAIL}`;

function sendViaHiddenForm(endpoint, fields) {
  return new Promise((resolve, reject) => {
    const frameName = 'form-target-' + Math.random().toString(36).slice(2);
    const iframe = document.createElement('iframe');
    iframe.name = frameName;
    iframe.title = 'form-submit-target';
    iframe.tabIndex = -1;
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden;';

    const form = document.createElement('form');
    form.method = 'POST';
    form.action = endpoint;
    form.target = frameName;
    form.acceptCharset = 'UTF-8';
    form.style.display = 'none';
    Object.entries(fields).forEach(([key, value]) => {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = key;
      input.value = String(value);
      form.appendChild(input);
    });

    let settled = false;
    const finish = (fn, arg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      iframe.remove();
      form.remove();
      fn(arg);
    };
    const timer = setTimeout(() => finish(reject, new Error('Form post timed out')), 20000);

    iframe.addEventListener('load', () => {
      try {
        if (iframe.contentWindow.location.href === 'about:blank') return;
      } catch (_) {
        // Cross-origin access throws = the real response page has loaded
      }
      finish(resolve);
    });

    document.body.appendChild(iframe);
    document.body.appendChild(form);
    form.submit();
  });
}

// ============================================================================
// SHARED HOOKS
// ============================================================================
function useInView(threshold = 0.2) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);

  return [ref, inView];
}

// ============================================================================
// INTERACTIVE 3D CANVAS ENGINE
// ============================================================================
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const project3D = (x, y, z, scale, centerX, centerY) => {
  const fov = 5.2;
  const depth = fov / (fov + z);
  return {
    x: centerX + x * scale * depth,
    y: centerY + y * scale * depth,
    depth,
  };
};

const rotate3D = (x, y, z, rotX, rotY, rotZ = 0) => {
  const cz = Math.cos(rotZ);
  const sz = Math.sin(rotZ);
  const x0 = x * cz - y * sz;
  const y0 = x * sz + y * cz;
  const cy = Math.cos(rotY);
  const sy = Math.sin(rotY);
  const x1 = x0 * cy - z * sy;
  const z1 = x0 * sy + z * cy;
  const cx = Math.cos(rotX);
  const sx = Math.sin(rotX);
  const y2 = y0 * cx - z1 * sx;
  const z2 = y0 * sx + z1 * cx;
  return { x: x1, y: y2, z: z2 };
};

const RING_SEGMENTS = 72;
const RINGS = [
  { r: 1.55, tiltX: 1.25, tiltZ: 0.2, spin: 0.55, sat: 0.0 },
  { r: 1.95, tiltX: 0.55, tiltZ: -0.7, spin: -0.4, sat: 2.1 },
  { r: 2.4, tiltX: -0.35, tiltZ: 1.1, spin: 0.3, sat: 4.2 },
];

function Interactive3DCanvas({ isDark }) {
  const canvasRef = useRef(null);
  const mouseRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0, px: -999, py: -999 });
  const lastMoveRef = useRef(0);
  const scrollRef = useRef(0);
  const pulsesRef = useRef([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const m = mouseRef.current;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    let rafId = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const isMobile = width < 768;

    const am = isDark ? 0.72 : 0.6;
    const brassRGB = isDark ? '244, 87, 15' : '168, 60, 22';
    const terraRGB = isDark ? '201, 184, 166' : '8, 145, 178';
    const starRGB = isDark ? '170, 195, 255' : '168, 60, 22';

    const phi = (1 + Math.sqrt(5)) / 2;
    const baseVerts = [
      [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
      [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
      [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
    ].map(([x, y, z]) => {
      const len = Math.hypot(x, y, z);
      return { x: x / len, y: y / len, z: z / len };
    });

    const adj = Array.from({ length: 12 }, () => Array(12).fill(false));
    const edges = [];
    for (let i = 0; i < 12; i++) {
      for (let j = i + 1; j < 12; j++) {
        const d = Math.hypot(
          baseVerts[i].x - baseVerts[j].x,
          baseVerts[i].y - baseVerts[j].y,
          baseVerts[i].z - baseVerts[j].z
        );
        if (d < 1.15) {
          adj[i][j] = adj[j][i] = true;
          edges.push([i, j]);
        }
      }
    }
    const faces = [];
    for (let i = 0; i < 12; i++) {
      for (let j = i + 1; j < 12; j++) {
        for (let k = j + 1; k < 12; k++) {
          if (adj[i][j] && adj[j][k] && adj[i][k]) faces.push([i, j, k]);
        }
      }
    }

    const particles = Array.from({ length: isMobile ? 22 : 56 }, (_, idx) => {
      const theta = Math.random() * Math.PI * 2;
      const phiA = Math.acos(2 * Math.random() - 1);
      const radius = 1.45 + Math.random() * 1.4;
      return {
        x: radius * Math.sin(phiA) * Math.cos(theta),
        y: radius * Math.sin(phiA) * Math.sin(theta),
        z: radius * Math.cos(phiA),
        size: 1.2 + Math.random() * 2.2,
        speed: (idx % 2 === 0 ? 1 : -1) * (0.0012 + Math.random() * 0.002),
        accent: idx % 3 === 0,
      };
    });

    const stars = Array.from({ length: isMobile ? 18 : 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      z: 0.25 + Math.random() * 0.75,
      ph: Math.random() * Math.PI * 2,
      s: 0.5 + Math.random() * 1.3,
    }));

    let time = 0;
    let lastNow = performance.now();
    let lastSY = window.scrollY || 0;
    let kick = 0;
    let extraRot = 0;
    let nextPulseAt = lastNow + 1200;

    const frame = (now) => {
      const dt = Math.min((now - lastNow) / 16.667, 3);
      lastNow = now;
      const speed = reduceMotion ? 0 : 1;
      time += 0.003 * dt * speed;

      const idle = now - lastMoveRef.current > 2800;
      const tx = idle ? Math.sin(time * 1.1) * 0.4 : m.targetX;
      const ty = idle ? Math.cos(time * 0.8) * 0.3 : m.targetY;
      m.x += (tx - m.x) * 0.05 * dt;
      m.y += (ty - m.y) * 0.05 * dt;

      const sy = scrollRef.current;
      kick = kick * 0.92 + clamp((sy - lastSY) * 0.00006, -0.004, 0.004);
      lastSY = sy;
      extraRot += kick * speed;

      const scrollFactor = Math.min(sy / 1800, 1.5);
      const rotY = time * 0.85 + m.x * 0.65 + scrollFactor * 1.1 + extraRot;
      const rotX = time * 0.35 + m.y * 0.45 + scrollFactor * 0.35;

      const breathe = 1 + Math.sin(time * 5) * 0.022;
      const scale = Math.min(width, height) * (width < 768 ? 0.24 : 0.29) * breathe;
      const centerX = (width < 1024 ? width * 0.5 : width * 0.64) - m.x * 18;
      const centerY = height * 0.48 - scrollFactor * 45 - m.y * 12;
      const P = (x, y, z) => project3D(x, y, z, scale, centerX, centerY);

      ctx.clearRect(0, 0, width, height);

      stars.forEach((s) => {
        const px = (((s.x * width - m.x * 22 * s.z) % width) + width) % width;
        const py = (((s.y * height - sy * 0.06 * s.z) % height) + height) % height;
        const tw = 0.55 + 0.45 * Math.sin(time * 14 + s.ph);
        ctx.beginPath();
        ctx.arc(px, py, s.s * s.z, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${starRGB}, ${(0.12 + 0.5 * s.z * tw) * (isDark ? 1 : 0.6)})`;
        ctx.fill();
      });

      const glow = ctx.createRadialGradient(centerX, centerY, 10, centerX, centerY, scale * 1.9);
      glow.addColorStop(0, `rgba(${brassRGB}, ${isDark ? 0.16 : 0.11})`);
      glow.addColorStop(0.55, `rgba(${terraRGB}, ${isDark ? 0.055 : 0.035})`);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      if (!reduceMotion && now > nextPulseAt) {
        pulsesRef.current.push(now);
        nextPulseAt = now + 9000;
      }
      pulsesRef.current = pulsesRef.current.filter((t0) => now - t0 < 2800);
      pulsesRef.current.forEach((t0) => {
        const age = (now - t0) / 2800;
        const r = scale * (0.7 + age * 3.1);
        const a = Math.pow(1 - age, 2) * 0.18 * am;
        ctx.beginPath();
        ctx.ellipse(centerX, centerY, r, r * (0.42 + m.y * 0.06), -0.22, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${terraRGB}, ${a})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });

      RINGS.forEach((ring, idx) => {
        const tiltX = ring.tiltX + Math.sin(time * 1.6 + idx * 2) * 0.18;
        const tiltZ = ring.tiltZ + Math.cos(time * 1.2 + idx) * 0.14;
        const toWorld = (ang) => {
          const local = rotate3D(Math.cos(ang) * ring.r, 0, Math.sin(ang) * ring.r, tiltX, 0, tiltZ);
          return rotate3D(local.x, local.y, local.z, rotX * 0.6, rotY * 0.55);
        };

        const pts = [];
        for (let i = 0; i <= RING_SEGMENTS; i++) {
          const g = toWorld((i / RING_SEGMENTS) * Math.PI * 2);
          pts.push({ ...P(g.x, g.y, g.z), z: g.z });
        }

        const rgb = idx % 2 === 0 ? terraRGB : brassRGB;
        ctx.lineWidth = 1;
        [
          { front: false, alpha: 0.12 },
          { front: true, alpha: 0.4 },
        ].forEach(({ front, alpha }) => {
          ctx.beginPath();
          for (let i = 0; i < RING_SEGMENTS; i++) {
            const a = pts[i];
            const b = pts[i + 1];
            if (((a.z + b.z) * 0.5 < 0) !== front) continue;
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
          ctx.strokeStyle = `rgba(${rgb}, ${alpha * am})`;
          ctx.stroke();
        });

        const sg = toWorld(ring.sat + time * ring.spin * 4);
        const sp = P(sg.x, sg.y, sg.z);
        const sAlpha = clamp((1.6 - sg.z) * 0.4, 0.25, 1);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 9 * sp.depth, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${0.16 * sAlpha * am})`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, Math.max(2, 3.4 * sp.depth), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${0.95 * sAlpha * am})`;
        ctx.fill();
      });

      const rv = baseVerts.map((v) => rotate3D(v.x, v.y, v.z, rotX, rotY));
      const pv = rv.map((r) => ({ ...P(r.x, r.y, r.z), z: r.z }));

      let lx = m.x * 0.9;
      let ly = m.y * 0.9 - 0.45;
      let lz = -1;
      const ll = Math.hypot(lx, ly, lz);
      lx /= ll;
      ly /= ll;
      lz /= ll;

      const litFaces = faces
        .map(([i, j, k]) => {
          const a = rv[i];
          const b = rv[j];
          const c = rv[k];
          const mx = (a.x + b.x + c.x) / 3;
          const my = (a.y + b.y + c.y) / 3;
          const mz = (a.z + b.z + c.z) / 3;
          let nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
          let ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
          let nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
          if (nx * mx + ny * my + nz * mz < 0) {
            nx = -nx;
            ny = -ny;
            nz = -nz;
          }
          const nl = Math.hypot(nx, ny, nz) || 1;
          nx /= nl;
          ny /= nl;
          nz /= nl;
          return {
            i,
            j,
            k,
            z: mz,
            facing: nz < 0,
            intensity: Math.max(0, nx * lx + ny * ly + nz * lz),
          };
        })
        .sort((p, q) => q.z - p.z);

      litFaces.forEach((f) => {
        const a = pv[f.i];
        const b = pv[f.j];
        const c = pv[f.k];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.closePath();
        ctx.fillStyle = `rgba(${brassRGB}, ${(f.facing ? 0.035 + f.intensity * 0.15 : 0.02) * am})`;
        ctx.fill();
        if (f.facing && f.intensity > 0.72) {
          ctx.fillStyle = `rgba(${terraRGB}, ${(f.intensity - 0.72) * 0.5 * am})`;
          ctx.fill();
        }
      });

      edges.forEach(([i, j]) => {
        const a = pv[i];
        const b = pv[j];
        const avgZ = (a.z + b.z) * 0.5;
        const alpha = clamp((1.2 - avgZ) * 0.34, 0.08, 0.65);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = `rgba(${brassRGB}, ${alpha * am})`;
        ctx.lineWidth = avgZ < 0 ? 1.35 : 0.75;
        ctx.stroke();
      });

      pv.forEach((v) => {
        const alpha = clamp((1.3 - v.z) * 0.45, 0.18, 0.95);
        ctx.beginPath();
        ctx.arc(v.x, v.y, Math.max(1.5, 3.2 * v.depth), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${brassRGB}, ${alpha * am})`;
        ctx.fill();
      });

      const iv = baseVerts.map((v) => {
        const r = rotate3D(v.x * 0.5, v.y * 0.5, v.z * 0.5, -rotX * 1.3, -rotY * 1.6);
        return { ...P(r.x, r.y, r.z), z: r.z };
      });
      ctx.lineWidth = 0.8;
      edges.forEach(([i, j]) => {
        const a = iv[i];
        const b = iv[j];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = `rgba(${terraRGB}, ${0.26 * am})`;
        ctx.stroke();
      });
      const coreR = scale * (0.3 + Math.sin(time * 9) * 0.03);
      const core = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, coreR);
      core.addColorStop(0, `rgba(${terraRGB}, ${0.38 * am})`);
      core.addColorStop(0.5, `rgba(${brassRGB}, ${0.14 * am})`);
      core.addColorStop(1, `rgba(${brassRGB}, 0)`);
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(centerX, centerY, coreR, 0, Math.PI * 2);
      ctx.fill();

      const pp = particles.map((p) => {
        const r = rotate3D(p.x, p.y, p.z, rotX * 0.8, rotY + time * p.speed * 140);
        const pr = P(r.x, r.y, r.z);
        return { x: pr.x, y: pr.y, depth: pr.depth, alpha: clamp((1.5 - r.z) * 0.32, 0.08, 0.85), p };
      });

      const linkD = isMobile ? 62 : 84;
      ctx.lineWidth = 0.7;
      for (let i = 0; i < pp.length; i++) {
        for (let j = i + 1; j < pp.length; j++) {
          const dx = pp[i].x - pp[j].x;
          const dy = pp[i].y - pp[j].y;
          const d2 = dx * dx + dy * dy;
          if (d2 > linkD * linkD) continue;
          const a = (1 - Math.sqrt(d2) / linkD) * 0.2 * Math.min(pp[i].alpha, pp[j].alpha) * am;
          ctx.beginPath();
          ctx.moveTo(pp[i].x, pp[i].y);
          ctx.lineTo(pp[j].x, pp[j].y);
          ctx.strokeStyle = `rgba(${brassRGB}, ${a})`;
          ctx.stroke();
        }
      }

      if (!idle && m.px > -500) {
        const reach = 150;
        pp.forEach((q) => {
          const d = Math.hypot(q.x - m.px, q.y - m.py);
          if (d >= reach) return;
          ctx.beginPath();
          ctx.moveTo(m.px, m.py);
          ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = `rgba(${terraRGB}, ${(1 - d / reach) * 0.4 * am})`;
          ctx.lineWidth = 0.8;
          ctx.stroke();
        });
      }

      pp.forEach((q) => {
        ctx.beginPath();
        ctx.arc(q.x, q.y, Math.max(0.8, q.p.size * q.depth), 0, Math.PI * 2);
        ctx.fillStyle = q.p.accent
          ? `rgba(${terraRGB}, ${q.alpha * am})`
          : `rgba(${brassRGB}, ${q.alpha * am})`;
        ctx.fill();
      });

      if (!reduceMotion) rafId = requestAnimationFrame(frame);
    };

    scrollRef.current = window.scrollY || 0;

    const onResize = () => {
      resize();
      if (reduceMotion) frame(performance.now());
    };
    const onPointerMove = (e) => {
      m.targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      m.targetY = (e.clientY / window.innerHeight - 0.5) * 2;
      m.px = e.clientX;
      m.py = e.clientY;
      lastMoveRef.current = performance.now();
    };
    const onPointerDown = () => {
      if (!reduceMotion) pulsesRef.current.push(performance.now());
    };
    const onScroll = () => {
      scrollRef.current = window.scrollY || 0;
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    frame(performance.now());

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll);
    };
  }, [isDark]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
    />
  );
}

// ============================================================================
// PREMIUM BACKGROUND SYSTEM
// ============================================================================
const GRAIN_URL =
  "url(\"data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

const METEORS = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 47) % 115,
  top: (i * 29) % 70,
  len: 60 + ((i * 37) % 110),
  dur: 4 + ((i * 7) % 6),
  delay: -((i * 13) % 10),
}));

function PremiumBackdrop({ isDark }) {
  const base = isDark
    ? 'radial-gradient(120% 70% at 85% 72%, rgba(255,122,24,0.55), rgba(190,62,6,0.25) 35%, transparent 65%), linear-gradient(160deg, #0d0502 0%, #1a0803 45%, #2c0e03 100%)'
    : 'radial-gradient(120% 70% at 85% 75%, rgba(255,140,50,0.28), transparent 60%), linear-gradient(160deg, #fffaf5 0%, #fbf0e6 100%)';
  const line = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(26,24,21,0.06)';

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden" style={{ background: base }}>
      {[30, 50, 70].map((x) => (
        <div key={x} className="absolute inset-y-0 w-px hidden sm:block" style={{ left: `${x}%`, background: line }} />
      ))}
      {METEORS.map((m, i) => (
        <span
          key={i}
          className={`meteor ${i % 2 ? 'hidden sm:block' : ''}`}
          style={{
            left: `${m.left}%`,
            top: `${m.top}%`,
            width: m.len,
            animationDuration: `${m.dur}s`,
            animationDelay: `${m.delay}s`,
            opacity: isDark ? 1 : 0.5,
          }}
        />
      ))}
      <svg className="absolute inset-x-0 bottom-0 w-full h-[22%]" viewBox="0 0 1200 200" preserveAspectRatio="none">
        <path d="M0 200 L0 150 L90 120 L170 145 L290 90 L380 135 L500 110 L610 150 L720 80 L830 125 L940 70 L1050 115 L1130 85 L1200 105 L1200 200 Z" fill={isDark ? 'rgba(20,6,1,0.65)' : 'rgba(180,90,40,0.10)'} />
      </svg>
    </div>
  );
}

function PremiumOverlay({ isDark }) {
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[2]"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 120% 90% at 50% 40%, transparent 55%, rgba(3,4,7,0.55) 100%)'
            : 'radial-gradient(ellipse 120% 90% at 50% 40%, transparent 60%, rgba(26,24,21,0.07) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[2]"
        style={{
          backgroundImage: GRAIN_URL,
          backgroundSize: '160px 160px',
          opacity: isDark ? 0.05 : 0.035,
          mixBlendMode: isDark ? 'overlay' : 'multiply',
        }}
      />
    </>
  );
}

// ============================================================================
// POND RIPPLE (click / tap par paani jaisi lehar)
// ============================================================================
function PondRipple() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let ripples = [];
    let raf = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    const draw = (now) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ripples = ripples.filter((r) => now - r.t < 1400);
      ripples.forEach((r) => {
        for (let i = 0; i < 3; i++) {
          const p = (now - r.t) / 1100 - i * 0.13;
          if (p <= 0 || p >= 1) continue;
          ctx.beginPath();
          ctx.arc(r.x, r.y, 170 * (1 - Math.pow(1 - p, 2)), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(217, 96, 46, ${(1 - p) * 0.55})`;
          ctx.lineWidth = 2.5 * (1 - p) + 0.5;
          ctx.stroke();
        }
      });
      raf = ripples.length ? requestAnimationFrame(draw) : 0;
    };
    const onDown = (e) => {
      ripples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      if (!raf) raf = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointerdown', onDown, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', onDown);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className="fixed inset-0 pointer-events-none z-[60]" />;
}

// ============================================================================
// SCROLL PROGRESS BAR
// ============================================================================
function ScrollProgress() {
  const barRef = useRef(null);

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? window.scrollY / max : 0;
      if (barRef.current) barRef.current.style.transform = `scaleX(${p})`;
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div aria-hidden="true" className="fixed top-0 inset-x-0 h-[3px] z-[70] pointer-events-none">
      <div
        ref={barRef}
        className="h-full origin-left bg-[#f4570f]"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  );
}

// ============================================================================
// CURSOR SPOTLIGHT (hidden on touch devices)
// ============================================================================
function CursorGlow({ isDark }) {
  const ref = useRef(null);

  useEffect(() => {
    if (window.matchMedia('(pointer: coarse)').matches) return;
    let x = window.innerWidth / 2;
    let y = window.innerHeight / 2;
    let tx = x;
    let ty = y;
    let raf;

    const onMove = (e) => {
      tx = e.clientX;
      ty = e.clientY;
    };
    const loop = () => {
      x += (tx - x) * 0.12;
      y += (ty - y) * 0.12;
      if (ref.current) ref.current.style.transform = `translate3d(${x - 260}px, ${y - 260}px, 0)`;
      raf = requestAnimationFrame(loop);
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    loop();
    return () => {
      window.removeEventListener('mousemove', onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  const rgb = isDark ? '244, 87, 15' : '168, 60, 22';

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 w-[520px] h-[520px] rounded-full z-[1] hidden md:block"
      style={{ background: `radial-gradient(circle, rgba(${rgb}, 0.075) 0%, transparent 65%)` }}
    />
  );
}

// ============================================================================
// CUSTOM CURSOR (sirf mouse wale device par)
// ============================================================================
function CustomCursor() {
  const dotRef = useRef(null);
  const ringRef = useRef(null);

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return;
    const dot = dotRef.current;
    const ring = ringRef.current;
    const root = document.documentElement;
    const ease = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0.18;
    let x = -100;
    let y = -100;
    let rx = x;
    let ry = y;
    let size = 1;
    let target = 1;
    let raf = 0;

    const onMove = (e) => {
      if (x === -100) {
        rx = e.clientX;
        ry = e.clientY;
      }
      x = e.clientX;
      y = e.clientY;
      const el = e.target;
      const typing = el.closest?.('input:not([type="range"]), textarea');
      target = el.closest?.('a, button, select, input[type="range"], .cursor-pointer') ? 1.8 : 1;
      root.classList.add('has-cursor');
      dot.style.opacity = ring.style.opacity = typing ? 0 : 1;
    };
    const hide = () => {
      dot.style.opacity = ring.style.opacity = 0;
    };
    const onDown = () => (target = 0.7);
    const onUp = () => (target = 1);
    const loop = () => {
      rx += (x - rx) * ease;
      ry += (y - ry) * ease;
      size += (target - size) * 0.2;
      dot.style.transform = `translate3d(${x - 4}px, ${y - 4}px, 0)`;
      ring.style.transform = `translate3d(${rx - 18}px, ${ry - 18}px, 0) scale(${size})`;
      raf = requestAnimationFrame(loop);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    root.addEventListener('mouseleave', hide);
    loop();
    return () => {
      cancelAnimationFrame(raf);
      root.classList.remove('has-cursor');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      root.removeEventListener('mouseleave', hide);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none">
      <div ref={ringRef} className="pointer-events-none fixed top-0 left-0 z-[100] w-9 h-9 rounded-full border border-[#ff7a2b] bg-[#f4570f]/10 opacity-0" />
      <div ref={dotRef} className="pointer-events-none fixed top-0 left-0 z-[100] w-2 h-2 rounded-full bg-[#ff7a2b] opacity-0" />
    </div>
  );
}

// ============================================================================
// ANIMATED COUNTER
// ============================================================================
function AnimatedCounter({ end, prefix = '', suffix = '', decimals = 0, duration = 1600 }) {
  const ref = useRef(null);
  const [val, setVal] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        const start = performance.now();
        const tick = (now) => {
          const p = Math.min((now - start) / duration, 1);
          const eased = 1 - Math.pow(1 - p, 3);
          setVal(end * eased);
          if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.4 }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [end, duration]);

  return (
    <span ref={ref}>
      {prefix}
      {val.toFixed(decimals)}
      {suffix}
    </span>
  );
}

// ============================================================================
// TYPEWRITER ROTATING WORD
// ============================================================================
const HERO_WORDS = ['3D Precision', 'Paid Media', 'Technical SEO', 'Smart CRO', 'Retention Flows'];

function RotatingWord({ words }) {
  const [index, setIndex] = useState(0);
  const [text, setText] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const word = words[index];
    let delay = deleting ? 36 : 80;
    if (!deleting && text === word) delay = 1700;
    else if (deleting && text === '') delay = 320;

    const id = setTimeout(() => {
      if (!deleting && text === word) {
        setDeleting(true);
      } else if (deleting && text === '') {
        setDeleting(false);
        setIndex((i) => (i + 1) % words.length);
      } else {
        setText(deleting ? word.slice(0, text.length - 1) : word.slice(0, text.length + 1));
      }
    }, delay);

    return () => clearTimeout(id);
  }, [text, deleting, index, words]);

  return (
    <span className="block min-h-[1.18em]">
      <span className="text-[#ff7a2b]">
        {text || '\u00A0'}
      </span>
      <span className="caret-blink inline-block w-[3px] h-[0.8em] ml-1.5 align-[-0.05em] bg-[#f4570f]" />
    </span>
  );
}

// ============================================================================
// MAGNETIC WRAPPER (disabled on touch devices)
// ============================================================================
function Magnetic({ children, strength = 0.28, className = '' }) {
  const ref = useRef(null);

  const onMove = (e) => {
    if (window.matchMedia('(pointer: coarse)').matches) return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - (r.left + r.width / 2)) * strength;
    const y = (e.clientY - (r.top + r.height / 2)) * strength;
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  };
  const onLeave = () => {
    if (ref.current) ref.current.style.transform = 'translate3d(0, 0, 0)';
  };

  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={`inline-block transition-transform duration-200 ease-out ${className}`}
    >
      {children}
    </div>
  );
}

// ============================================================================
// CONFETTI BURST
// ============================================================================
function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) => {
        const angle = (i / 30) * Math.PI * 2 + Math.random() * 0.4;
        const dist = 90 + Math.random() * 120;
        return {
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist - 40,
          rot: Math.random() * 540,
          delay: Math.random() * 140,
          color: ['#f4570f', '#ff7a2b', '#c9b8a6', '#edeae3'][i % 4],
          w: 6 + Math.random() * 6,
        };
      }),
    []
  );

  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-20 w-0 h-0">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            '--dx': `${p.dx}px`,
            '--dy': `${p.dy}px`,
            '--rot': `${p.rot}deg`,
            animationDelay: `${p.delay}ms`,
            background: p.color,
            width: p.w,
            height: p.w * 0.45,
          }}
        />
      ))}
    </div>
  );
}

// ============================================================================
// TRUE ISOMETRIC 3D BAR (responsive width & depth for phones)
// ============================================================================
function Bar3D({ pct, front, side, top, depth = 12 }) {
  return (
    <div
      className="relative w-10 sm:w-20"
      style={{ height: `${pct}%`, transition: 'height 0.6s cubic-bezier(0.22, 1, 0.36, 1)' }}
    >
      <div className="absolute inset-0 rounded-[2px]" style={{ background: front }} />
      <div
        className="absolute top-0 left-full h-full"
        style={{
          width: depth,
          background: side,
          transformOrigin: 'left top',
          transform: 'skewY(-45deg)',
        }}
      />
      <div
        className="absolute left-0 w-full"
        style={{
          bottom: '100%',
          height: depth,
          background: top,
          transformOrigin: 'left bottom',
          transform: 'skewX(-45deg)',
        }}
      />
    </div>
  );
}

// ============================================================================
// TRUE CSS 3D TILT CARD (disabled on touch devices for smooth mobile UX)
// ============================================================================
function TiltCard3D({ children, className = '', maxTilt = 10, onClick }) {
  const cardRef = useRef(null);
  const [style, setStyle] = useState({
    transform: 'perspective(1200px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)',
    sheenX: 50,
    sheenY: 50,
    hovered: false,
  });

  const handleMouseMove = useCallback(
    (e) => {
      if (window.matchMedia('(pointer: coarse)').matches) return;
      if (!cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rotateY = (px - 0.5) * (maxTilt * 2);
      const rotateX = (0.5 - py) * (maxTilt * 2);

      setStyle({
        transform: `perspective(1200px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale3d(1.02, 1.02, 1.02)`,
        sheenX: Math.round(px * 100),
        sheenY: Math.round(py * 100),
        hovered: true,
      });
    },
    [maxTilt]
  );

  const handleMouseLeave = useCallback(() => {
    setStyle({
      transform: 'perspective(1200px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)',
      sheenX: 50,
      sheenY: 50,
      hovered: false,
    });
  }, []);

  return (
    <div
      ref={cardRef}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: style.transform,
        transformStyle: 'preserve-3d',
        transition: style.hovered ? 'transform 0.08s ease-out' : 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className={`relative will-change-transform ${className}`}
    >
      <div
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300 z-10"
        style={{
          opacity: style.hovered ? 1 : 0,
          background: `radial-gradient(circle at ${style.sheenX}% ${style.sheenY}%, rgba(244, 87, 15, 0.13), transparent 62%)`,
        }}
      />
      {children}
    </div>
  );
}

// ============================================================================
// 3D SCROLL REVEAL WRAPPER
// ============================================================================
function Reveal3D({ children, className = '', delay = 0 }) {
  const [ref, visible] = useInView(0.1);

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: `${delay}ms`,
        transform: visible
          ? 'perspective(1200px) translateY(0px) rotateX(0deg) scale(1)'
          : 'perspective(1200px) translateY(28px) rotateX(6deg) scale(0.98)',
        opacity: visible ? 1 : 0,
        transition: 'transform 0.7s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.6s ease-out',
      }}
      className={className}
    >
      {children}
    </div>
  );
}

// ============================================================================
// FOOTER: ghoomta hua glass orb
// ============================================================================
const ORB_ITEMS = ['Meta', 'Ads', 'GA4', 'SEO', 'CRO', 'CRM', 'UGC', 'A/B', 'Shop', 'Mail', 'ROAS', 'CAPI'];

function GlassOrb() {
  const boxRef = useRef(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const tiles = Array.from(box.querySelectorAll('[data-tile]'));
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;

    const draw = (now) => {
      const radius = box.clientWidth * 0.36;
      const spin = still ? 0.6 : now * 0.00035;
      tiles.forEach((tile, i) => {
        const y = (1 - ((i + 0.5) / tiles.length) * 2) * 0.75;
        const r = Math.sqrt(1 - y * y);
        const a = i * 2.39996 + spin;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const depth = (z + 1) / 2;
        tile.style.transform = `translate(-50%, -50%) translate(${x * radius}px, ${y * radius}px) scale(${0.65 + depth * 0.45})`;
        tile.style.opacity = 0.3 + depth * 0.7;
        tile.style.zIndex = Math.round(depth * 100);
      });
      if (!still) raf = requestAnimationFrame(draw);
    };

    draw(performance.now());
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      ref={boxRef}
      aria-hidden="true"
      className="relative mx-auto w-[min(78vw,440px)] aspect-square rounded-full border border-white/10"
      style={{
        background:
          'radial-gradient(circle at 35% 25%, rgba(255,255,255,0.10), transparent 30%), radial-gradient(circle at 50% 60%, transparent 40%, rgba(244,87,15,0.28) 100%)',
        boxShadow: 'inset 0 0 60px rgba(244,87,15,0.18), 0 30px 80px rgba(0,0,0,0.45)',
      }}
    >
      <div className="absolute inset-[7%] rounded-full border border-white/10" />
      {ORB_ITEMS.map((item) => (
        <span
          key={item}
          data-tile
          className="absolute left-1/2 top-1/2 w-12 h-12 sm:w-16 sm:h-16 rounded-2xl border border-white/15 bg-[#3a1405]/80 text-[#fff1e6] font-ui text-[11px] sm:text-sm font-semibold flex items-center justify-center"
        >
          {item}
        </span>
      ))}
    </div>
  );
}

// ============================================================================
// PORTFOLIO DATA
// ============================================================================
const SERVICES = [
  {
    icon: TrendingUp,
    title: 'Performance & Paid Media',
    tag: 'Meta · Google · TikTok',
    desc: 'Full-funnel paid acquisition engineered for profitable scale, creative testing sprints, and compounding blended ROAS.',
    metric: '4.8× Avg ROAS',
  },
  {
    icon: Search,
    title: 'SEO & Organic Growth',
    tag: 'Technical · Programmatic',
    desc: 'High-intent search architecture, Core Web Vitals optimization, and authority content hubs that capture non-branded demand.',
    metric: '+340% Traffic',
  },
  {
    icon: Layers,
    title: 'Conversion Rate Optimization',
    tag: 'A/B Testing · Funnels',
    desc: 'Heatmap audits, high-converting landing pages, and checkout friction removal to turn existing traffic into revenue.',
    metric: '+62% CVR Lift',
  },
  {
    icon: Sparkles,
    title: 'Social & Creative Strategy',
    tag: 'UGC · Short-Form',
    desc: 'Thumb-stopping ad hooks, founder storytelling, and creator seeding engines that lower CPA and build category recall.',
    metric: '18M+ Views',
  },
  {
    icon: Mail,
    title: 'Lifecycle & Retention',
    tag: 'Klaviyo · WhatsApp CRM',
    desc: 'Automated welcome, cart recovery, and VIP replenishment flows across Email and WhatsApp to maximize customer LTV.',
    metric: '42% Flow Rev',
  },
  {
    icon: BarChart3,
    title: 'Analytics & Attribution',
    tag: 'GA4 · CAPI · Looker',
    desc: 'Server-side tracking (sGTM & Meta CAPI) and executive Looker Studio dashboards so every marketing rupee is accounted for.',
    metric: '99.4% Match',
  },
];

const BENTO_SPANS = ['lg:col-span-2', '', '', 'lg:col-span-2', '', 'lg:col-span-2'];

const KPIS = [
  {
    label: 'Average Blended ROAS',
    sub: 'Across 40+ D2C & SaaS accounts',
    counter: { end: 4.8, decimals: 1, suffix: '×' },
    spark: [6, 9, 8, 13, 12, 18, 24],
  },
  {
    label: 'Ad Spend Managed',
    sub: 'Meta, Google, YouTube & TikTok',
    counter: { end: 12, prefix: '₹', suffix: 'Lk+' },
    spark: [4, 6, 9, 9, 14, 17, 22],
  },
  {
    label: 'Organic Traffic Growth',
    sub: 'Compounding non-branded SEO',
    counter: { end: 340, prefix: '+', suffix: '%' },
    spark: [5, 5, 8, 11, 16, 21, 30],
  },
];

function Sparkline({ data, width = 120, height = 44 }) {
  const gradId = useMemo(() => 'sg' + Math.random().toString(36).slice(2, 8), []);
  const max = Math.max(...data);
  const min = Math.min(...data);
  const pts = data.map((v, i) => [
    (i / (data.length - 1)) * width,
    height - 5 - ((v - min) / (max - min || 1)) * (height - 10),
  ]);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `0,${height} ${line} ${width},${height}`;
  const last = pts[pts.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className="w-20 h-9 sm:w-[120px] sm:h-[44px] shrink-0"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f4570f" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#f4570f" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#${gradId})`} />
      <polyline points={line} fill="none" stroke="#f4570f" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="2.75" fill="#c9b8a6" />
    </svg>
  );
}

const PROCESS = [
  {
    icon: Compass,
    title: 'Audit & Discover',
    time: 'Week 1',
    desc: 'Deep-dive into ad accounts, analytics, funnels and competitors to find the leaks and the leverage.',
  },
  {
    icon: Target,
    title: 'Strategy & Roadmap',
    time: 'Week 2',
    desc: 'A prioritised 90-day plan: channels, creative angles, budget splits and the KPIs that actually matter.',
  },
  {
    icon: Rocket,
    title: 'Launch & Test',
    time: 'Weeks 3–6',
    desc: 'Rapid creative and landing-page experiments, clean tracking, and weekly learnings instead of guesswork.',
  },
  {
    icon: Activity,
    title: 'Scale & Compound',
    time: 'Ongoing',
    desc: 'Double down on winners, expand into new channels and layer retention so every cohort pays back more.',
  },
];

const CASE_STUDIES = [
  {
    id: 'aurum-botanicals',
    category: 'Paid Ads',
    client: 'Aurum Botanicals (D2C Skincare)',
    headline: 'Scaled monthly revenue from ₹18L to ₹1.4Cr in 6 months',
    metric: '5.2× ROAS',
    secondary: '-38% Blended CPA',
    challenge:
      'Ad account was fragmented across 22 overlapping ad sets with rising CPAs and poor iOS attribution after scaling past ₹20L/month.',
    strategy:
      'Consolidated into a 3-tier Meta Advantage+ & Google Shopping structure, deployed weekly 12-hook UGC creative sprints, and implemented server-side Meta CAPI.',
    stack: ['Meta Ads', 'Google Shopping', 'sGTM + CAPI', 'Triple Whale'],
    before: '₹18L / mo · 2.4× ROAS',
    after: '₹1.4Cr / mo · 5.2× ROAS',
  },
  {
    id: 'finflow-saas',
    category: 'SEO',
    client: 'FinFlow Cloud (B2B SaaS)',
    headline: '340% organic traffic surge & 3.1× inbound demo pipeline',
    metric: '+340% Organic',
    secondary: '60+ Top-3 Keywords',
    challenge:
      'Over-reliance on expensive LinkedIn and Google Search ads with a ₹14,500+ Cost Per Qualified Demo and weak organic visibility.',
    strategy:
      'Fixed 420+ technical crawl issues, built 65 programmatic comparison & integration landing pages, and executed a digital PR backlink sprint.',
    stack: ['Semrush', 'Ahrefs', 'GA4', 'Webflow CMS'],
    before: '14K visits/mo · 42 demos',
    after: '61.6K visits/mo · 131 demos',
  },
  {
    id: 'kora-living',
    category: 'CRO',
    client: 'Kora Living (Home & Decor)',
    headline: 'Lifted storewide checkout conversion rate by 62%',
    metric: '+62% CVR',
    secondary: '+24% AOV Boost',
    challenge:
      'Strong paid traffic from Instagram Reels, but mobile product pages had a 78% bounce rate and high cart abandonment at shipping.',
    strategy:
      'Redesigned mobile PDP above-the-fold hierarchy, added sticky bundle upsells, transparent delivery estimators, and 1-click express checkout.',
    stack: ['Shopify Plus', 'Microsoft Clarity', 'VWO', 'GA4'],
    before: '1.85% CVR · ₹2,850 AOV',
    after: '3.01% CVR · ₹3,540 AOV',
  },
  {
    id: 'roast-atelier',
    category: 'Lifecycle',
    client: 'Roast Atelier (Artisanal Coffee)',
    headline: '42% of total store revenue driven by Email & WhatsApp',
    metric: '42% Retention Rev',
    secondary: '2.6× Repeat Rate',
    challenge:
      'High first-order acquisition cost with only 14% of customers returning for a second bag within 60 days.',
    strategy:
      'Built 9 automated Klaviyo & WhatsApp lifecycle flows including brew-guide onboarding, 21-day predictive replenishment, and VIP win-back.',
    stack: ['Klaviyo', 'Interakt WhatsApp', 'Shopify', 'Looker Studio'],
    before: '14% Repeat · 11% Email Rev',
    after: '36% Repeat · 42% Flow Rev',
  },
];

const PLATFORMS = [
  'Meta Ads',
  'Google Ads',
  'Google Analytics 4',
  'Klaviyo',
  'Shopify Plus',
  'HubSpot CRM',
  'Semrush',
  'Looker Studio',
  'Triple Whale',
];

const TESTIMONIALS = [
  {
    quote:
      'Aman rebuilt our entire Meta & Google acquisition engine from scratch. We crossed ₹1Cr/month while actually lowering our blended CPA.',
    name: 'Rohan Malhotra',
    role: 'Founder, Aurum Botanicals',
    result: '5.2× Blended ROAS',
  },
  {
    quote:
      'Rarely do you find a marketer who understands both creative storytelling and server-side attribution. Our CRO and SEO pipeline tripled in two quarters.',
    name: 'Ananya Deshmukh',
    role: 'VP Growth, FinFlow Cloud',
    result: '+340% Organic Growth',
  },
  {
    quote:
      'Our Klaviyo and WhatsApp retention flows now generate over 40% of our monthly revenue on autopilot. Best growth investment we made.',
    name: 'Kabir Sethi',
    role: 'Co-Founder, Roast Atelier',
    result: '42% Retention Revenue',
  },
];

const SECTION_IDS = ['home', 'services', 'process', 'work', 'roas-lab', 'testimonials', 'contact'];

const EMPTY_FORM = {
  name: '',
  email: '',
  website: '',
  budget: '₹2L – ₹10L / month',
  goal: 'Scale Paid Ads & ROAS',
  message: '',
};

// ============================================================================
// MAIN SINGLE-PAGE 3D PORTFOLIO APPLICATION
// ============================================================================
export default function App() {
  const [isDark, setIsDark] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('home');
  const [showTop, setShowTop] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const [activeFilter, setActiveFilter] = useState('All');
  const [selectedStudy, setSelectedStudy] = useState(null);

  const [currency, setCurrency] = useState('INR');
  const [adBudget, setAdBudget] = useState(5000);
  const [targetRoas, setTargetRoas] = useState(4.8);
  const [aov, setAov] = useState(2500);

  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formStatus, setFormStatus] = useState('idle');
  const [formServerError, setFormServerError] = useState('');
  const [submittedAt, setSubmittedAt] = useState('');
  const honeypotRef = useRef(null);

  const [processLineRef, processLineIn] = useInView(0.3);

  // Ink reveal: naya theme button se gole me phailta hai
  const toggleTheme = (e) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduce) {
      setIsDark((d) => !d);
      return;
    }
    const box = e.currentTarget.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

    const transition = document.startViewTransition(() => flushSync(() => setIsDark((d) => !d)));
    transition.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 750, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(() => {});
  };

  const handleCurrencySwitch = (nextCurr) => {
    if (nextCurr === currency) return;
    setCurrency(nextCurr);
    if (nextCurr === 'USD') {
      setAdBudget(6000);
      setAov(85);
    } else {
      setAdBudget(5000);
      setAov(2500);
    }
  };

  const formatMoney = (val) => {
    if (currency === 'INR') {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
      }).format(val);
    }
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(val);
  };

  const projectedRevenue = Math.round(adBudget * targetRoas);
  const netGrowth = Math.max(0, projectedRevenue - adBudget);
  const estOrders = Math.max(1, Math.round(projectedRevenue / Math.max(1, aov)));
  const maxBarRef = Math.max(projectedRevenue, 1);
  const currencySymbol = currency === 'INR' ? '₹' : '$';

  const filteredStudies =
    activeFilter === 'All'
      ? CASE_STUDIES
      : CASE_STUDIES.filter((s) => s.category === activeFilter);

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (formStatus === 'sending') return;

    const errs = {};
    if (!formData.name.trim()) errs.name = 'Please enter your name.';
    if (!formData.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      errs.email = 'Please enter a valid work email.';
    }
    if (!formData.website.trim()) errs.website = 'Please enter your website URL.';
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }
    setFormErrors({});
    setFormServerError('');

    if (honeypotRef.current?.checked) {
      setFormStatus('success');
      return;
    }

    setFormStatus('sending');
    const stamp = new Date().toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    });

    const payload = {
      _subject: `New Free Growth Audit request from ${formData.name.trim()}`,
      _template: 'table',
      _captcha: 'false',
      _honey: '',
      name: formData.name.trim(),
      email: formData.email.trim(),
      website: formData.website.trim(),
      monthly_ad_budget: formData.budget,
      primary_goal: formData.goal,
      message: formData.message.trim() || '(no extra details)',
      submitted_at: `${stamp} (IST)`,
      page_url: window.location.href,
    };

    try {
      let res;
      try {
        res = await fetch(FORM_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload),
        });
      } catch (blockedErr) {
        console.warn('AJAX submit was blocked, retrying with hidden form post:', blockedErr);
        await sendViaHiddenForm(FORM_ENDPOINT.replace('/ajax/', '/'), payload);
        setSubmittedAt(`${stamp} IST`);
        setFormStatus('success');
        return;
      }
      const data = await res.json().catch(() => ({}));
      const ok = res.ok && (data.success === true || data.success === 'true');
      if (!ok) throw new Error(data.message || 'Request failed');

      setSubmittedAt(`${stamp} IST`);
      setFormStatus('success');
    } catch (err) {
      const needsActivation = /activat/i.test(err?.message || '');
      console.error(
        needsActivation
          ? 'FormSubmit needs one-time activation: open the "Activate Form" email sent to ' +
            CONTACT_EMAIL +
            ' (check Spam/Promotions too), click the button, then submit the form again.'
          : 'Form submit error:',
        err
      );
      setFormStatus('error');
      setFormServerError(
        needsActivation
          ? "This form isn't active yet. The site owner needs to confirm the one-time activation email, then please try again shortly."
          : "Couldn't send your request. Please try again in a moment."
      );
    }
  };

  const resetForm = () => {
    setFormStatus('idle');
    setFormServerError('');
    setFormErrors({});
    setFormData(EMPTY_FORM);
  };

  // Close modal / turn off flashlight on Escape
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSelectedStudy(null);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveSection(entry.target.id);
        });
      },
      { rootMargin: '-45% 0px -50% 0px' }
    );
    SECTION_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    const onScroll = () => {
      setShowTop(window.scrollY > 700);
      setScrolled(window.scrollY > 20);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const themeBg = isDark ? 'bg-[#11100e] text-[#edeae3]' : 'bg-[#f6f4ef] text-[#1a1815]';
  const surfaceCard = isDark
    ? 'bg-[#191816]/80 border-white/[0.08] shadow-[0_20px_50px_rgba(0,0,0,0.5)]'
    : 'bg-white/90 border-[#1a1815]/10 shadow-[0_12px_32px_rgba(26,24,21,0.06)]';
  const mutedText = isDark ? 'text-[#a19c92]' : 'text-[#5f5a52]';
  const accentGold = isDark ? 'text-[#e8804f]' : 'text-[#a83c16]';
  const accentTerra = isDark ? 'text-[#c9b8a6]' : 'text-[#6f5a48]';
  const hairline = isDark ? 'border-white/[0.07]' : 'border-[#1a1815]/10';
  const inputBase = isDark
    ? 'bg-[#11100e]/80 border-[#f4570f]/20 text-[#edeae3] placeholder:text-[#a19c92]/50'
    : 'bg-[#f6f4ef] border-[#1a1815]/20 text-[#1a1815] placeholder:text-[#5f5a52]/60';

  const navLinks = [
    { label: 'Home', href: '#home' },
    { label: 'Services', href: '#services' },
    { label: 'Process', href: '#process' },
    { label: 'Work', href: '#work' },
    { label: 'ROAS Lab', href: '#roas-lab' },
    { label: 'Testimonials', href: '#testimonials' },
    { label: 'Contact', href: '#contact' },
  ];

  const barPalette = {
    budget: {
      front: 'linear-gradient(to top, #24221f, #4a4640)',
      side: '#1a1917',
      top: '#66615a',
    },
    growth: {
      front: 'linear-gradient(to top, #8a7562, #c9b8a6)',
      side: '#5e4f42',
      top: '#e3d8cc',
    },
    revenue: {
      front: 'linear-gradient(to top, #a83c16, #f4570f, #e8804f)',
      side: '#7c2d11',
      top: '#f2ab87',
    },
  };

  return (
    <div className={`relative min-h-screen w-full overflow-x-hidden transition-colors duration-500 ${themeBg}`}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@1&display=swap');
        @import url('https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap');

        html {
          scroll-behavior: smooth;
          overflow-x: hidden;
        }
        body {
          overflow-x: hidden;
        }
        .font-display {
          font-family: 'Inter Tight', 'Inter', system-ui, sans-serif;
          font-weight: 600;
          letter-spacing: -0.03em;
        }
        .font-body {
          font-family: 'Inter', system-ui, sans-serif;
        }
        .font-ui {
          font-family: 'Inter', system-ui, sans-serif;
        }
        .font-code {
          font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
        }
        ::view-transition-old(root),
        ::view-transition-new(root) {
          animation: none;
          mix-blend-mode: normal;
        }
        .liquid-glass {
          -webkit-backdrop-filter: blur(14px) saturate(190%);
          backdrop-filter: blur(14px) saturate(190%);
          box-shadow: inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -10px 22px rgba(255,255,255,0.04), 0 10px 30px rgba(0,0,0,0.22);
        }
        .font-serif-i { font-family: 'Instrument Serif', Georgia, serif; font-style: italic; font-weight: 400; }
        .footer-grad {
          display: inline-block;
          padding: 0 0.08em 0.12em;
          margin-bottom: -0.12em;
          background: linear-gradient(90deg, #ffffff, #ffc999 45%, #ff8a1f 75%, #ff4200);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
        }
        .meteor {
          position: absolute;
          height: 2px;
          border-radius: 9px;
          background: linear-gradient(90deg, #ffd9a8, rgba(255,120,30,0.5) 25%, transparent);
          rotate: -35deg;
          animation: meteorFall linear infinite;
        }
        @keyframes meteorFall {
          0% { translate: 160px -112px; }
          100% { translate: -340px 238px; }
        }
        @media (prefers-reduced-motion: reduce) { .meteor { animation: none !important; } }
        html.has-cursor, html.has-cursor * { cursor: none !important; }
        html.has-cursor input:not([type="range"]), html.has-cursor textarea { cursor: text !important; }
        .grad-text {
          color: #ff7a2b;
        }

        @keyframes marqueeScroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        @keyframes marqueeScrollReverse {
          0% { transform: translateX(-50%); }
          100% { transform: translateX(0); }
        }
        .animate-marquee {
          display: flex;
          width: max-content;
          animation: marqueeScroll 28s linear infinite;
        }
        .animate-marquee-reverse {
          display: flex;
          width: max-content;
          animation: marqueeScrollReverse 34s linear infinite;
        }
        .animate-marquee:hover,
        .animate-marquee-reverse:hover {
          animation-play-state: paused;
        }

        .aurora {
          position: absolute;
          border-radius: 9999px;
          filter: blur(90px);
          will-change: transform;
        }
        .aurora-a {
          width: min(620px, 90vw);
          height: min(620px, 90vw);
          top: -12%;
          left: -8%;
          animation: auroraA 26s ease-in-out infinite alternate;
        }
        .aurora-b {
          width: min(560px, 85vw);
          height: min(560px, 85vw);
          bottom: -14%;
          right: -6%;
          animation: auroraB 32s ease-in-out infinite alternate;
        }
        @keyframes auroraA {
          0% { transform: translate3d(0, 0, 0) scale(1); }
          100% { transform: translate3d(90px, 70px, 0) scale(1.12); }
        }
        @keyframes auroraB {
          0% { transform: translate3d(0, 0, 0) scale(1.05); }
          100% { transform: translate3d(-80px, -60px, 0) scale(0.95); }
        }

        @keyframes caretBlink {
          0%, 49% { opacity: 1; }
          50%, 100% { opacity: 0; }
        }
        .caret-blink { animation: caretBlink 1s steps(1) infinite; }

        @keyframes scrollDot {
          0% { transform: translateY(0); opacity: 1; }
          70% { transform: translateY(12px); opacity: 0; }
          100% { transform: translateY(0); opacity: 0; }
        }
        .scroll-dot { animation: scrollDot 1.8s ease-in-out infinite; }

        @keyframes modalIn {
          0% { opacity: 0; transform: perspective(1000px) translateY(24px) rotateX(10deg) scale(0.96); }
          100% { opacity: 1; transform: perspective(1000px) translateY(0) rotateX(0) scale(1); }
        }
        .animate-modal-in { animation: modalIn 0.45s cubic-bezier(0.22, 1, 0.36, 1) both; }

        .confetti-piece {
          position: absolute;
          border-radius: 2px;
          opacity: 0;
          animation: confettiBurst 1.2s cubic-bezier(0.2, 0.8, 0.3, 1) forwards;
        }
        @keyframes confettiBurst {
          0% { opacity: 1; transform: translate(0, 0) rotate(0deg); }
          100% { opacity: 0; transform: translate(var(--dx), calc(var(--dy) + 90px)) rotate(var(--rot)); }
        }

        @media (prefers-reduced-motion: reduce) {
          html { scroll-behavior: auto; }
          .animate-marquee, .animate-marquee-reverse,
          .scroll-dot, .caret-blink, .confetti-piece, .animate-modal-in, .aurora {
            animation: none !important;
          }
        }
      `}</style>

      <ScrollProgress />
      <PondRipple />
      <CustomCursor />
      <PremiumBackdrop isDark={isDark} />
      
      
      


      {/* ====================================================================
          STICKY GLASSMORPHIC NAVBAR
      ==================================================================== */}
      <header className="fixed top-3 inset-x-0 z-40 px-3 sm:px-6">
        <div
          className={`max-w-7xl mx-auto h-16 rounded-2xl border px-3 sm:px-4 flex items-center justify-between gap-2 transition-colors duration-300 ${
            scrolled || mobileMenuOpen
              ? isDark ? 'liquid-glass bg-[#1a0803]/55 border-white/10' : 'liquid-glass bg-white/60 border-white/70'
              : 'border-transparent'
          }`}
        >
          {/* Brand */}
          <a href="#home" className="flex items-center gap-2 sm:gap-2.5 group min-w-0">
            <div className="w-8 h-8 shrink-0 rounded-lg bg-[#f4570f] flex items-center justify-center text-white font-display text-base shadow-[0_0_22px_rgba(244,87,15,0.45)] group-hover:scale-110 transition-transform duration-300">
              A
            </div>
            <div className="font-display text-base sm:text-lg leading-none truncate">
              Aman Digital
              <span className={`hidden sm:inline font-code text-[10px] font-normal ml-2 ${mutedText}`}>
                / growth
              </span>
            </div>
          </a>

          {/* Desktop Navigation */}
          <nav className={`hidden lg:flex items-center gap-1 font-ui text-[13px] p-1.5 rounded-2xl border ${isDark ? 'border-white/15' : 'border-[#1a1815]/10'}`}>
            {navLinks.map((link) => {
              const isActive = activeSection === link.href.slice(1);
              return (
                <a
                  key={link.href}
                  href={link.href}
                  className={`px-3 py-2 rounded-xl transition-colors ${
                    isActive
                      ? isDark
                        ? 'bg-white/[0.07] text-white'
                        : 'bg-[#1a1815]/[0.06] text-[#1a1815]'
                      : `${mutedText} ${isDark ? 'hover:text-white' : 'hover:text-[#1a1815]'}`
                  }`}
                >
                  {link.label}
                </a>
              );
            })}
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              aria-label="Toggle Theme"
              className={`p-2 rounded-lg border transition-colors ${hairline} ${
                isDark ? 'hover:bg-white/[0.07] text-[#edeae3]' : 'hover:bg-[#1a1815]/[0.06] text-[#1a1815]'
              }`}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="hidden sm:block">
              <Magnetic strength={0.2}>
                <a
                  href="#contact"
                  className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full font-ui text-[13px] font-semibold transition-transform hover:scale-105 ${isDark ? 'bg-white text-[#130501]' : 'bg-[#130501] text-white'}`}
                >
                  Book Free Audit
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </Magnetic>
            </div>

            <button
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle Menu"
              className={`lg:hidden p-2 rounded-lg border ${hairline}`}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div
            className={`lg:hidden max-w-6xl mx-auto mt-2 rounded-xl border backdrop-blur-xl p-3 space-y-1 font-ui shadow-2xl ${
              isDark ? 'bg-[#161513]/95 border-white/[0.08]' : 'bg-white/95 border-[#1a1815]/10'
            }`}
          >
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`block px-3 py-2.5 rounded-lg text-sm font-medium ${
                  activeSection === link.href.slice(1) ? accentGold : ''
                }`}
              >
                {link.label}
              </a>
            ))}
            <a
              href="#contact"
              onClick={() => setMobileMenuOpen(false)}
              className="mt-2 w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#f4570f] text-white text-sm font-semibold"
            >
              Book Free Audit
              <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>
        )}
      </header>

      {/* ====================================================================
          MAIN SINGLE-PAGE CONTENT
      ==================================================================== */}
      <main className="relative z-10">
        {/* ------------------------------------------------------------------
            1. HERO SECTION
        ------------------------------------------------------------------ */}
        <section
          id="home"
          className="relative min-h-screen pt-24 pb-16 sm:pt-28 sm:pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col justify-center"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Column */}
            <div className="lg:col-span-7 space-y-5 sm:space-y-6">
              <div
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[10px] sm:text-[11px] font-code uppercase tracking-[0.12em] sm:tracking-[0.14em] ${
                  isDark
                    ? 'bg-[#191816]/80 border-[#f4570f]/30 text-[#e8804f]'
                    : 'bg-[#ffffff]/85 border-[#a83c16]/30 text-[#a83c16]'
                }`}
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                Performance Marketing · SEO · CRO
              </div>

              <h1 className="font-display text-4xl sm:text-6xl lg:text-7xl leading-[1.06] tracking-tight">
                Scaling Ambitious Brands with
                <RotatingWord words={HERO_WORDS} />
                <span>& Data.</span>
              </h1>

              <p className={`font-body text-base sm:text-xl leading-relaxed max-w-2xl ${mutedText}`}>
                I help D2C and B2B SaaS founders turn unpredictable ad spend into compounding
                revenue systems—combining high-converting paid media, technical SEO, and retention
                engineering.
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4 pt-2">
                <Magnetic className="w-full sm:w-auto">
                  <a
                    href="#contact"
                    className="w-full sm:w-auto px-6 py-3.5 sm:py-3 rounded-lg bg-[#f4570f] text-white font-ui text-sm font-semibold tracking-wide shadow-[0_12px_30px_rgba(244,87,15,0.28)] hover:shadow-[0_16px_40px_rgba(244,87,15,0.42)] transition-shadow inline-flex items-center justify-center gap-2"
                  >
                    Get Your Free Growth Audit
                    <ArrowUpRight className="w-4 h-4" />
                  </a>
                </Magnetic>
                <Magnetic className="w-full sm:w-auto">
                  <a
                    href="#work"
                    className={`w-full sm:w-auto px-6 py-3.5 sm:py-3 rounded-lg border font-ui text-sm font-medium transition-colors inline-flex items-center justify-center gap-2 ${
                      isDark
                        ? 'border-[#edeae3]/20 hover:bg-[#edeae3]/10'
                        : 'border-[#1a1815]/25 hover:bg-[#1a1815]/5'
                    }`}
                  >
                    Explore Case Studies
                    <ChevronRight className="w-4 h-4" />
                  </a>
                </Magnetic>
              </div>

              <div className={`flex items-center gap-2.5 pt-1 font-ui text-xs ${mutedText}`}>
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70 animate-ping" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                </span>
                Open for new projects · Replies within 24 hours
              </div>
            </div>

            {/* Right Column: KPI Dashboard */}
            <div className="lg:col-span-5">
              <TiltCard3D
                maxTilt={5}
                className={`rounded-xl border backdrop-blur-xl overflow-hidden ${surfaceCard}`}
              >
                <div style={{ transform: 'translateZ(18px)' }}>
                  <div className={`flex items-center justify-between px-4 py-3 border-b ${hairline}`}>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f57]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#febc2e]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#28c840]" />
                    </div>
                    <span className={`font-code text-[11px] ${mutedText}`}>growth.dashboard</span>
                    <span className={`font-code text-[10px] ${mutedText}`}>sample data</span>
                  </div>
                  <div className={`divide-y ${isDark ? 'divide-white/[0.07]' : 'divide-[#1a1815]/10'}`}>
                    {KPIS.map((kpi) => (
                      <div key={kpi.label} className="flex items-center justify-between gap-3 sm:gap-4 px-4 py-4 sm:px-5 sm:py-5">
                        <div className="min-w-0">
                          <div className={`font-ui text-xs ${mutedText}`}>{kpi.label}</div>
                          <div className={`font-display text-3xl sm:text-5xl mt-1 ${isDark ? 'text-white' : 'text-[#1a1815]'}`}>
                            <AnimatedCounter {...kpi.counter} />
                          </div>
                          <div className={`font-ui text-[11px] mt-1 ${mutedText}`}>{kpi.sub}</div>
                        </div>
                        <Sparkline data={kpi.spark} />
                      </div>
                    ))}
                  </div>
                </div>
              </TiltCard3D>
            </div>
          </div>

          {/* Scroll hint */}
          <a
            href="#services"
            aria-label="Scroll to services"
            className="hidden lg:flex absolute bottom-6 left-1/2 -translate-x-1/2 flex-col items-center gap-2"
          >
            <span className={`font-code text-[10px] uppercase tracking-[0.24em] ${mutedText}`}>Scroll</span>
            <span
              className={`w-5 h-8 rounded-full border flex justify-center pt-1.5 ${
                isDark ? 'border-[#f4570f]/40' : 'border-[#a83c16]/50'
              }`}
            >
              <span className="scroll-dot w-1 h-2 rounded-full bg-[#f4570f]" />
            </span>
          </a>
        </section>

        {/* ------------------------------------------------------------------
            2. SERVICES SECTION
        ------------------------------------------------------------------ */}
        <section id="services" className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
          <Reveal3D>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-10 sm:mb-14">
              <div>
                <p className={`font-code text-[11px] uppercase tracking-[0.16em] ${accentGold} mb-2`}>
                  Core Capabilities
                </p>
                <h2 className="font-display text-3xl sm:text-5xl leading-tight">
                  Full-Funnel Growth <span className="grad-text">Architecture</span>
                </h2>
              </div>
              <p className={`font-body text-base sm:text-lg max-w-md ${mutedText}`}>
                Every channel engineered to work together—acquisition, conversion, and retention
                under one measurable system.
              </p>
            </div>
          </Reveal3D>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {SERVICES.map((svc, idx) => {
              const Icon = svc.icon;
              return (
                <Reveal3D key={svc.title} delay={idx * 70} className={BENTO_SPANS[idx]}>
                  <TiltCard3D
                    maxTilt={10}
                    className={`group h-full p-6 sm:p-7 rounded-xl border backdrop-blur-md flex flex-col justify-between overflow-hidden ${surfaceCard}`}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none select-none absolute -bottom-4 right-4 font-display text-7xl sm:text-8xl leading-none opacity-[0.07] group-hover:opacity-[0.14] group-hover:-translate-y-1 transition-all duration-500"
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>

                    <div style={{ transform: 'translateZ(24px)' }}>
                      <div className="flex items-center justify-between gap-2 mb-5">
                        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-lg bg-[#f4570f]/10 border border-[#f4570f]/30 flex items-center justify-center group-hover:rotate-6 group-hover:scale-110 transition-transform duration-300 shrink-0">
                          <Icon className={`w-5 h-5 sm:w-6 sm:h-6 ${accentGold}`} />
                        </div>
                        <span
                          className={`text-[10px] sm:text-[11px] font-ui uppercase tracking-widest px-2.5 py-1 rounded-full border ${
                            isDark
                              ? 'border-[#f4570f]/25 text-[#e8804f]'
                              : 'border-[#a83c16]/25 text-[#a83c16]'
                          }`}
                        >
                          {svc.metric}
                        </span>
                      </div>
                      <h3 className="font-display text-2xl sm:text-3xl mb-2">{svc.title}</h3>
                      <p className={`font-ui text-xs uppercase tracking-wider mb-3 ${accentTerra}`}>
                        {svc.tag}
                      </p>
                      <p className={`font-body text-sm sm:text-base leading-relaxed ${mutedText}`}>
                        {svc.desc}
                      </p>
                    </div>
                  </TiltCard3D>
                </Reveal3D>
              );
            })}
          </div>
        </section>

        {/* ------------------------------------------------------------------
            2.5 PROCESS TIMELINE
        ------------------------------------------------------------------ */}
        <section id="process" className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
          <Reveal3D>
            <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
              <p className={`font-code text-[11px] uppercase tracking-[0.16em] ${accentGold} mb-2`}>
                How We Work
              </p>
              <h2 className="font-display text-3xl sm:text-5xl">
                From Audit to <span className="grad-text">Compounding Growth</span>
              </h2>
            </div>
          </Reveal3D>

          <div ref={processLineRef} className="relative grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-8 sm:gap-y-10">
            <div
              aria-hidden="true"
              className={`hidden lg:block absolute top-6 left-[12.5%] right-[12.5%] h-px ${
                isDark ? 'bg-[#f4570f]/15' : 'bg-[#1a1815]/15'
              }`}
            >
              <div
                className="h-full bg-[#f4570f] transition-[width] duration-[1800ms] ease-out"
                style={{ width: processLineIn ? '100%' : '0%' }}
              />
            </div>

            {PROCESS.map((step, idx) => {
              const Icon = step.icon;
              return (
                <Reveal3D key={step.title} delay={idx * 120}>
                  <div className="flex flex-col items-center text-center">
                    <div
                      className={`relative z-10 w-12 h-12 rounded-full border flex items-center justify-center mb-4 sm:mb-5 ${
                        isDark
                          ? 'bg-[#11100e] border-[#f4570f]/50'
                          : 'bg-[#f6f4ef] border-[#a83c16]/50'
                      }`}
                    >
                      <Icon className={`w-5 h-5 ${accentGold}`} />
                      <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#f4570f] text-white font-ui text-[10px] font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                    </div>
                    <TiltCard3D
                      maxTilt={8}
                      className={`w-full p-5 sm:p-6 rounded-xl border backdrop-blur-md ${surfaceCard}`}
                    >
                      <div style={{ transform: 'translateZ(20px)' }}>
                        <p className={`font-code text-[11px] uppercase tracking-[0.16em] mb-2 ${accentTerra}`}>
                          {step.time}
                        </p>
                        <h3 className="font-display text-xl sm:text-2xl mb-2">{step.title}</h3>
                        <p className={`font-body text-sm sm:text-base leading-relaxed ${mutedText}`}>
                          {step.desc}
                        </p>
                      </div>
                    </TiltCard3D>
                  </div>
                </Reveal3D>
              );
            })}
          </div>
        </section>

        {/* ------------------------------------------------------------------
            3. CASE STUDIES SECTION
        ------------------------------------------------------------------ */}
        <section id="work" className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
          <Reveal3D>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8 sm:mb-10">
              <div>
                <p className={`font-code text-[11px] uppercase tracking-[0.16em] ${accentGold} mb-2`}>
                  Selected Case Studies
                </p>
                <h2 className="font-display text-3xl sm:text-5xl leading-tight">
                  Verified Revenue <span className="grad-text">Outcomes</span>
                </h2>
              </div>

              <div className="flex flex-wrap gap-2 font-ui text-xs">
                {['All', 'Paid Ads', 'SEO', 'CRO', 'Lifecycle'].map((tab) => {
                  const active = activeFilter === tab;
                  return (
                    <button
                      key={tab}
                      onClick={() => setActiveFilter(tab)}
                      className={`px-3.5 py-2 rounded-full border transition-all ${
                        active
                          ? 'bg-[#f4570f] text-white border-transparent font-semibold scale-105'
                          : isDark
                            ? 'border-[#f4570f]/25 text-[#a19c92] hover:text-[#edeae3]'
                            : 'border-[#1a1815]/20 text-[#5f5a52] hover:text-[#1a1815]'
                      }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>
            </div>
          </Reveal3D>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-7">
            {filteredStudies.map((study, idx) => (
              <Reveal3D key={study.id} delay={idx * 80}>
                <TiltCard3D
                  maxTilt={8}
                  onClick={() => setSelectedStudy(study)}
                  className={`cursor-pointer p-6 sm:p-8 rounded-xl border backdrop-blur-md h-full flex flex-col justify-between group ${surfaceCard}`}
                >
                  <div style={{ transform: 'translateZ(22px)' }}>
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <span className={`font-code text-[11px] uppercase tracking-wider ${accentTerra}`}>
                        {study.category} · {study.client}
                      </span>
                      <ArrowUpRight
                        className={`w-5 h-5 shrink-0 ${accentGold} group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform`}
                      />
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl leading-snug mb-4 sm:mb-5">
                      {study.headline}
                    </h3>
                    <p className={`font-body text-sm sm:text-base leading-relaxed mb-6 ${mutedText}`}>
                      {study.strategy}
                    </p>
                  </div>

                  <div
                    style={{ transform: 'translateZ(30px)' }}
                    className={`pt-5 border-t flex flex-wrap items-center justify-between gap-3 ${
                      isDark ? 'border-[#f4570f]/15' : 'border-[#1a1815]/12'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2.5 sm:gap-4">
                      <span className={`font-display text-2xl sm:text-3xl ${accentGold}`}>
                        {study.metric}
                      </span>
                      <span
                        className={`font-ui text-xs px-2.5 py-1 rounded-full border ${
                          isDark ? 'border-[#edeae3]/15 text-[#a19c92]' : 'border-[#1a1815]/15 text-[#5f5a52]'
                        }`}
                      >
                        {study.secondary}
                      </span>
                    </div>
                    <span className={`font-ui text-xs font-medium ${accentGold}`}>
                      View Breakdown →
                    </span>
                  </div>
                </TiltCard3D>
              </Reveal3D>
            ))}
          </div>
        </section>

        {/* ------------------------------------------------------------------
            4. INTERACTIVE 3D ROAS & GROWTH ESTIMATOR
        ------------------------------------------------------------------ */}
        <section id="roas-lab" className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
          <Reveal3D>
            <div className={`p-5 sm:p-10 lg:p-12 rounded-2xl border backdrop-blur-md ${surfaceCard}`}>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 sm:mb-10">
                <div>
                  <p className={`font-code text-[11px] uppercase tracking-[0.16em] ${accentGold} mb-2 flex items-center gap-2`}>
                    <Sliders className="w-3.5 h-3.5" />
                    Interactive 3D ROAS Lab
                  </p>
                  <h2 className="font-display text-3xl sm:text-5xl">
                    Simulate Your <span className="grad-text">Growth Trajectory</span>
                  </h2>
                </div>

                <div
                  className={`inline-flex self-start p-1 rounded-full border font-ui text-xs ${
                    isDark ? 'border-[#f4570f]/25 bg-[#11100e]/70' : 'border-[#1a1815]/15 bg-[#ece8e0]'
                  }`}
                >
                  {['INR', 'USD'].map((curr) => (
                    <button
                      key={curr}
                      onClick={() => handleCurrencySwitch(curr)}
                      className={`px-4 py-1.5 rounded-full transition-all font-semibold ${
                        currency === curr ? 'bg-[#f4570f] text-white' : mutedText
                      }`}
                    >
                      {curr === 'INR' ? '₹ INR' : '$ USD'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                {/* Sliders */}
                <div className="lg:col-span-6 space-y-6 sm:space-y-7">
                  <div>
                    <div className="flex justify-between font-ui text-sm mb-2">
                      <span className={mutedText}>Monthly Ad Budget</span>
                      <span className="font-semibold">{formatMoney(adBudget)}</span>
                    </div>
                    <input
                      type="range"
                      min={currency === 'INR' ? 5000 : 60}
                      max={currency === 'INR' ? 100000 : 150000}
                      step={currency === 'INR' ? 5000 : 1000}
                      value={adBudget}
                      onChange={(e) => setAdBudget(Number(e.target.value))}
                      className="w-full accent-[#f4570f] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between font-ui text-sm mb-2">
                      <span className={mutedText}>Target Blended ROAS</span>
                      <span className={`font-semibold ${accentGold}`}>{targetRoas.toFixed(1)}×</span>
                    </div>
                    <input
                      type="range"
                      min="1.5"
                      max="10"
                      step="0.1"
                      value={targetRoas}
                      onChange={(e) => setTargetRoas(Number(e.target.value))}
                      className="w-full accent-[#c9b8a6] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between font-ui text-sm mb-2">
                      <span className={mutedText}>Average Order Value (AOV)</span>
                      <span className="font-semibold">{formatMoney(aov)}</span>
                    </div>
                    <input
                      type="range"
                      min={currency === 'INR' ? 500 : 20}
                      max={currency === 'INR' ? 25000 : 500}
                      step={currency === 'INR' ? 100 : 5}
                      value={aov}
                      onChange={(e) => setAov(Number(e.target.value))}
                      className="w-full accent-[#f4570f] cursor-pointer"
                    />
                  </div>

                  {/* Output Summary Grid (Stacks cleanly on mobile) */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                    <div
                      className={`p-4 rounded-lg border ${
                        isDark ? 'bg-[#11100e]/70 border-[#f4570f]/20' : 'bg-[#f6f4ef] border-[#1a1815]/12'
                      }`}
                    >
                      <div className={`text-[11px] font-ui uppercase ${mutedText}`}>Monthly Rev</div>
                      <div className={`font-display text-2xl sm:text-2xl lg:text-3xl mt-1 break-words ${accentGold}`}>
                        {formatMoney(projectedRevenue)}
                      </div>
                    </div>
                    <div
                      className={`p-4 rounded-lg border ${
                        isDark ? 'bg-[#11100e]/70 border-[#f4570f]/20' : 'bg-[#f6f4ef] border-[#1a1815]/12'
                      }`}
                    >
                      <div className={`text-[11px] font-ui uppercase ${mutedText}`}>Est. Orders</div>
                      <div className="font-display text-2xl sm:text-2xl lg:text-3xl mt-1">
                        {estOrders.toLocaleString()}
                      </div>
                    </div>
                    <div
                      className={`p-4 rounded-lg border ${
                        isDark ? 'bg-[#11100e]/70 border-[#f4570f]/20' : 'bg-[#f6f4ef] border-[#1a1815]/12'
                      }`}
                    >
                      <div className={`text-[11px] font-ui uppercase ${mutedText}`}>Net Over Spend</div>
                      <div className={`font-display text-2xl sm:text-2xl lg:text-3xl mt-1 break-words ${accentTerra}`}>
                        +{formatMoney(netGrowth)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Animated Isometric 3D Bar Chart */}
                <div className="lg:col-span-6">
                  <div
                    className={`p-4 sm:p-8 rounded-xl border h-72 sm:h-80 flex flex-col justify-end relative overflow-hidden ${
                      isDark ? 'bg-[#11100e]/80 border-[#f4570f]/20' : 'bg-[#ece8e0]/80 border-[#1a1815]/12'
                    }`}
                  >
                    <div aria-hidden="true" className="absolute inset-x-0 bottom-14 top-8 flex flex-col justify-between pointer-events-none">
                      {[0, 1, 2, 3].map((l) => (
                        <div key={l} className={`h-px w-full ${isDark ? 'bg-[#f4570f]/8' : 'bg-[#1a1815]/8'}`} />
                      ))}
                    </div>

                    <div className="relative flex items-end justify-around h-52 sm:h-56 gap-2 sm:gap-6 px-1 sm:px-2 pt-6">
                      {[
                        {
                          label: 'Ad Budget',
                          val: adBudget,
                          pct: Math.max(16, Math.round((adBudget / maxBarRef) * 88)),
                          palette: barPalette.budget,
                        },
                        {
                          label: 'Net Growth',
                          val: netGrowth,
                          pct: Math.max(20, Math.round((netGrowth / maxBarRef) * 88)),
                          palette: barPalette.growth,
                        },
                        {
                          label: 'Projected Rev',
                          val: projectedRevenue,
                          pct: 88,
                          palette: barPalette.revenue,
                        },
                      ].map((bar) => (
                        <div key={bar.label} className="flex flex-col items-center flex-1 h-full justify-end min-w-0">
                          <Bar3D
                            pct={bar.pct}
                            front={bar.palette.front}
                            side={bar.palette.side}
                            top={bar.palette.top}
                          />
                          <span className="font-ui text-[11px] sm:text-xs font-semibold mt-3 text-center truncate max-w-full">
                            {formatMoney(bar.val)}
                          </span>
                          <span className={`font-ui text-[10px] sm:text-[11px] uppercase tracking-wider mt-1 text-center ${mutedText}`}>
                            {bar.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <p className={`font-ui text-xs mt-3 text-center ${mutedText}`}>
                    Every {currencySymbol}1 in ad spend → {currencySymbol}
                    {targetRoas.toFixed(1)} in revenue. Illustrative projection, not a guarantee.
                  </p>
                </div>
              </div>
            </div>
          </Reveal3D>
        </section>

        {/* ------------------------------------------------------------------
            5. TECH STACK DUAL MARQUEE & CLIENT TESTIMONIALS
        ------------------------------------------------------------------ */}
        <section id="testimonials" className="py-16 sm:py-20">
          <div
            className={`py-5 sm:py-6 border-y overflow-hidden mb-16 sm:mb-20 ${
              isDark ? 'border-[#f4570f]/15 bg-[#161513]/70' : 'border-[#1a1815]/12 bg-[#ece8e0]/70'
            }`}
          >
            <div className="animate-marquee gap-8 sm:gap-12 items-center">
              {[...PLATFORMS, ...PLATFORMS].map((platform, idx) => (
                <span
                  key={idx}
                  className={`font-display text-xl sm:text-3xl tracking-wide flex items-center gap-8 sm:gap-12 ${mutedText}`}
                >
                  {platform}
                  <span className="text-[#f4570f] text-sm">✦</span>
                </span>
              ))}
            </div>
          </div>

          <div className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
            <Reveal3D>
              <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-14">
                <p className={`font-code text-[11px] uppercase tracking-[0.16em] ${accentGold} mb-2`}>
                  Client Voices
                </p>
                <h2 className="font-display text-3xl sm:text-5xl">
                  Trusted by Growth-Focused <span className="grad-text">Founders</span>
                </h2>
              </div>
            </Reveal3D>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
              {TESTIMONIALS.map((item, idx) => (
                <Reveal3D key={item.name} delay={idx * 80}>
                  <TiltCard3D
                    maxTilt={9}
                    className={`h-full p-6 sm:p-7 rounded-xl border backdrop-blur-md flex flex-col justify-between ${surfaceCard}`}
                  >
                    <div style={{ transform: 'translateZ(20px)' }}>
                      <Quote className={`w-7 h-7 mb-4 opacity-70 ${accentGold}`} />
                      <p className="font-body text-base sm:text-lg leading-relaxed mb-6">“{item.quote}”</p>
                    </div>
                    <div
                      style={{ transform: 'translateZ(26px)' }}
                      className={`pt-4 border-t flex flex-wrap items-center justify-between gap-2 ${
                        isDark ? 'border-[#f4570f]/15' : 'border-[#1a1815]/12'
                      }`}
                    >
                      <div>
                        <div className="font-ui text-sm font-semibold">{item.name}</div>
                        <div className={`font-ui text-xs ${mutedText}`}>{item.role}</div>
                      </div>
                      <span className={`font-ui text-[11px] font-semibold ${accentGold}`}>
                        {item.result}
                      </span>
                    </div>
                  </TiltCard3D>
                </Reveal3D>
              ))}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------------
            6. CONTACT / FREE GROWTH AUDIT SECTION
        ------------------------------------------------------------------ */}
        <section id="contact" className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
          <Reveal3D>
            <div className={`relative p-5 sm:p-12 rounded-2xl border backdrop-blur-md ${surfaceCard}`}>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                <div className="lg:col-span-5 space-y-4 sm:space-y-5">
                  <p className={`font-code text-[11px] uppercase tracking-[0.16em] ${accentGold}`}>
                    Free Growth Audit
                  </p>
                  <h2 className="font-display text-3xl sm:text-5xl leading-tight">
                    Ready to Scale <span className="grad-text">Profitably?</span>
                  </h2>
                  <p className={`font-body text-base sm:text-lg leading-relaxed ${mutedText}`}>
                    Share your storefront or SaaS URL and I will send a personalized 15-minute Loom
                    audit covering your ad account, SEO gaps, and conversion quick wins within 24
                    hours.
                  </p>
                  <div className="space-y-2.5 pt-2 font-ui text-sm">
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className={`w-4 h-4 shrink-0 ${accentGold}`} />
                      <span>Zero-obligation 24-hour video teardown</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Globe className={`w-4 h-4 shrink-0 ${accentGold}`} />
                      <span>Working with D2C & SaaS brands globally</span>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7">
                  {formStatus === 'success' ? (
                    <div
                      className={`relative p-5 sm:p-8 rounded-xl border text-center space-y-4 ${
                        isDark ? 'bg-[#11100e]/80 border-[#f4570f]/30' : 'bg-[#f6f4ef] border-[#a83c16]/30'
                      }`}
                    >
                      <Confetti />
                      <CheckCircle2 className={`w-12 h-12 mx-auto ${accentGold}`} />
                      <h3 className="font-display text-2xl sm:text-3xl">Audit Request Received</h3>
                      <p className={`font-body text-sm sm:text-base ${mutedText}`}>
                        Thank you, <strong className={isDark ? 'text-[#edeae3]' : 'text-[#1a1815]'}>{formData.name}</strong>.
                        Your custom growth teardown for <span className="italic break-all">{formData.website}</span> will
                        be sent to {formData.email} within 24 hours.
                      </p>

                      <div className="text-left pt-1">
                        <p className={`font-code text-[10px] uppercase tracking-[0.16em] mb-2 ${accentGold}`}>
                          Submitted Details
                        </p>
                        <dl
                          className={`rounded-lg border divide-y font-ui text-sm ${
                            isDark
                              ? 'border-[#f4570f]/20 divide-white/[0.07] bg-[#191816]/70'
                              : 'border-[#1a1815]/12 divide-[#1a1815]/10 bg-white'
                          }`}
                        >
                          {[
                            ['Name', formData.name],
                            ['Email', formData.email],
                            ['Website', formData.website],
                            ['Monthly budget', formData.budget],
                            ['Primary goal', formData.goal],
                            ['Message', formData.message.trim()],
                            ['Submitted', submittedAt],
                          ]
                            .filter(([, value]) => value)
                            .map(([label, value]) => (
                              <div key={label} className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 sm:gap-4 px-4 py-2.5">
                                <dt className={`shrink-0 pt-0.5 text-[11px] uppercase tracking-wider ${mutedText}`}>
                                  {label}
                                </dt>
                                <dd className="min-w-0 text-left sm:text-right break-words">{value}</dd>
                              </div>
                            ))}
                        </dl>
                      </div>
                      <button
                        onClick={resetForm}
                        className={`font-code text-[11px] uppercase tracking-wider underline underline-offset-4 ${accentGold}`}
                      >
                        Submit Another Request
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleFormSubmit} noValidate className="space-y-4 font-ui">
                      <input
                        ref={honeypotRef}
                        type="checkbox"
                        name="botcheck"
                        tabIndex={-1}
                        autoComplete="off"
                        className="hidden"
                        aria-hidden="true"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className={`block text-xs uppercase tracking-wider mb-1.5 ${mutedText}`}>
                            Full Name *
                          </label>
                          <input
                            type="text"
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            placeholder="Aman"
                            className={`w-full px-4 py-3 rounded-lg border text-sm focus:outline-none focus:border-[#f4570f] focus:ring-2 focus:ring-[#f4570f]/20 transition-shadow ${inputBase}`}
                          />
                          {formErrors.name && (
                            <p className="text-xs text-[#ff6b6b] mt-1">{formErrors.name}</p>
                          )}
                        </div>
                        <div>
                          <label className={`block text-xs uppercase tracking-wider mb-1.5 ${mutedText}`}>
                            Work Email *
                          </label>
                          <input
                            type="email"
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                            placeholder="founder@brand.com"
                            className={`w-full px-4 py-3 rounded-lg border text-sm focus:outline-none focus:border-[#f4570f] focus:ring-2 focus:ring-[#f4570f]/20 transition-shadow ${inputBase}`}
                          />
                          {formErrors.email && (
                            <p className="text-xs text-[#ff6b6b] mt-1">{formErrors.email}</p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className={`block text-xs uppercase tracking-wider mb-1.5 ${mutedText}`}>
                          Website / Store URL *
                        </label>
                        <input
                          type="url"
                          value={formData.website}
                          onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                          placeholder="https://yourbrand.com"
                          className={`w-full px-4 py-3 rounded-lg border text-sm focus:outline-none focus:border-[#f4570f] focus:ring-2 focus:ring-[#f4570f]/20 transition-shadow ${inputBase}`}
                        />
                        {formErrors.website && (
                          <p className="text-xs text-[#ff6b6b] mt-1">{formErrors.website}</p>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className={`block text-xs uppercase tracking-wider mb-1.5 ${mutedText}`}>
                            Monthly Ad Budget
                          </label>
                          <select
                            value={formData.budget}
                            onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
                            className={`w-full px-4 py-3 rounded-lg border text-sm focus:outline-none focus:border-[#f4570f] focus:ring-2 focus:ring-[#f4570f]/20 transition-shadow ${
                              isDark
                                ? 'bg-[#11100e] border-[#f4570f]/20 text-[#edeae3]'
                                : 'bg-[#f6f4ef] border-[#1a1815]/20 text-[#1a1815]'
                            }`}
                          >
                            <option>Under ₹2L / month</option>
                            <option>₹2L – ₹10L / month</option>
                            <option>₹10L – ₹50L / month</option>
                            <option>₹50L+ / month</option>
                          </select>
                        </div>
                        <div>
                          <label className={`block text-xs uppercase tracking-wider mb-1.5 ${mutedText}`}>
                            Primary Goal
                          </label>
                          <select
                            value={formData.goal}
                            onChange={(e) => setFormData({ ...formData, goal: e.target.value })}
                            className={`w-full px-4 py-3 rounded-lg border text-sm focus:outline-none focus:border-[#f4570f] focus:ring-2 focus:ring-[#f4570f]/20 transition-shadow ${
                              isDark
                                ? 'bg-[#11100e] border-[#f4570f]/20 text-[#edeae3]'
                                : 'bg-[#f6f4ef] border-[#1a1815]/20 text-[#1a1815]'
                            }`}
                          >
                            <option>Scale Paid Ads & ROAS</option>
                            <option>Grow Organic SEO Traffic</option>
                            <option>Improve Store CRO</option>
                            <option>Klaviyo & WhatsApp Retention</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className={`block text-xs uppercase tracking-wider mb-1.5 ${mutedText}`}>
                          Anything specific? (optional)
                        </label>
                        <textarea
                          rows={3}
                          value={formData.message}
                          onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                          placeholder="Current challenges, channels you're running, targets…"
                          className={`w-full px-4 py-3 rounded-lg border text-sm resize-none focus:outline-none focus:border-[#f4570f] focus:ring-2 focus:ring-[#f4570f]/20 transition-shadow ${inputBase}`}
                        />
                      </div>

                      {formServerError && (
                        <div
                          role="alert"
                          className={`flex items-start gap-2.5 p-3.5 rounded-lg border text-sm ${
                            isDark
                              ? 'bg-[#ff6b6b]/10 border-[#ff6b6b]/40 text-[#ffb3b3]'
                              : 'bg-[#d92d20]/8 border-[#d92d20]/35 text-[#b42318]'
                          }`}
                        >
                          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                          <span>{formServerError}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={formStatus === 'sending'}
                        className="w-full py-3.5 rounded-lg bg-[#f4570f] text-white font-semibold text-sm tracking-wide shadow-lg hover:brightness-110 transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                      >
                        {formStatus === 'sending' ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Sending…
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4" />
                            Request Free Growth Audit
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </Reveal3D>
        </section>
      </main>

      {/* ====================================================================
          FOOTER
      ==================================================================== */}
      <footer className="relative z-10 overflow-hidden border-t border-white/10 text-[#edeae3] font-ui" style={{ background: 'radial-gradient(70% 80% at 22% 45%, rgba(244,87,15,0.16), transparent 70%), #130501' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-[auto_1fr_1.2fr] items-center gap-10">
          <nav aria-label="Footer" className="order-3 lg:order-1 flex lg:flex-col justify-center gap-3">
            {[
              [Compass, 'Home', '#home'],
              [Layers, 'Services', '#services'],
              [BarChart3, 'Work', '#work'],
              [Mail, 'Contact', '#contact'],
            ].map(([Icon, label, href]) => (
              <a key={label} href={href} aria-label={label} title={label} className="w-14 h-14 rounded-2xl border border-white/10 flex items-center justify-center hover:bg-white/10 hover:border-[#f4570f]/60 transition-colors">
                <Icon className="w-5 h-5" />
              </a>
            ))}
          </nav>
          <div className="order-2">
            <GlassOrb />
          </div>
          <div className="order-1 lg:order-3 text-center">
            <h2 className="font-display text-6xl sm:text-8xl leading-[0.95]">
              <span className="footer-grad">Make every</span>
              <br />
              <span className="footer-grad">click</span>
              <br />
              <span className="footer-grad font-serif-i">count.</span>
            </h2>
            <a href="#contact" className="mt-10 inline-flex items-center gap-4 text-xs sm:text-sm font-semibold uppercase tracking-[0.12em]">
              Get a reply within 24h
              <span className="w-14 h-14 rounded-full bg-white text-[#130501] flex items-center justify-center">
                <Mail className="w-5 h-5" />
              </span>
            </a>
          </div>
        </div>
        <div className="border-t border-white/10 py-5 px-4 text-center text-xs text-[#a19c92]">
          Aman Digital · © {new Date().getFullYear()} All rights reserved.
        </div>
      </footer>

      {/* Back to top */}
      <a
        href="#home"
        aria-label="Back to top"
        className={`fixed bottom-5 right-5 z-50 w-11 h-11 rounded-full bg-[#f4570f] text-white flex items-center justify-center shadow-[0_10px_30px_rgba(244,87,15,0.35)] hover:scale-110 transition-all duration-300 ${
          showTop ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        <ArrowUp className="w-5 h-5" />
      </a>

      {/* ====================================================================
          CASE STUDY DETAIL MODAL
      ==================================================================== */}
      {selectedStudy && (
        <div
          onClick={() => setSelectedStudy(null)}
          className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`animate-modal-in w-full max-w-2xl rounded-2xl border p-5 sm:p-9 max-h-[90vh] overflow-y-auto ${
              isDark
                ? 'bg-[#191816] border-[#f4570f]/30 text-[#edeae3]'
                : 'bg-[#ffffff] border-[#1a1815]/20 text-[#1a1815]'
            }`}
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <p className={`font-code text-[11px] uppercase tracking-wider ${accentTerra}`}>
                  {selectedStudy.category} · {selectedStudy.client}
                </p>
                <h3 className="font-display text-2xl sm:text-4xl mt-1">
                  {selectedStudy.headline}
                </h3>
              </div>
              <button
                onClick={() => setSelectedStudy(null)}
                aria-label="Close modal"
                className="p-2 rounded-full hover:bg-[#f4570f]/15 hover:rotate-90 transition-all shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-3 mb-6">
              <div
                className={`p-4 rounded-lg border ${
                  isDark ? 'bg-[#11100e] border-[#f4570f]/15' : 'bg-[#f6f4ef] border-[#1a1815]/12'
                }`}
              >
                <div className={`font-ui text-[11px] uppercase ${mutedText}`}>Before</div>
                <div className="font-display text-xl sm:text-2xl mt-1">{selectedStudy.before}</div>
              </div>
              <ArrowRight className={`w-5 h-5 mx-auto rotate-90 sm:rotate-0 ${accentGold}`} />
              <div
                className={`p-4 rounded-lg border ${
                  isDark ? 'bg-[#f4570f]/10 border-[#f4570f]/35' : 'bg-[#f4570f]/15 border-[#a83c16]/35'
                }`}
              >
                <div className={`font-ui text-[11px] uppercase ${accentGold}`}>After</div>
                <div className={`font-display text-xl sm:text-2xl mt-1 ${accentGold}`}>
                  {selectedStudy.after}
                </div>
              </div>
            </div>

            <div className="space-y-4 font-body text-sm sm:text-base leading-relaxed">
              <div>
                <h4 className="font-code text-[11px] uppercase tracking-wider mb-1 text-[#f4570f]">
                  The Challenge
                </h4>
                <p className={mutedText}>{selectedStudy.challenge}</p>
              </div>
              <div>
                <h4 className="font-code text-[11px] uppercase tracking-wider mb-1 text-[#f4570f]">
                  Execution & Strategy
                </h4>
                <p className={mutedText}>{selectedStudy.strategy}</p>
              </div>
              <div>
                <h4 className="font-code text-[11px] uppercase tracking-wider mb-2 text-[#f4570f]">
                  Tech Stack Used
                </h4>
                <div className="flex flex-wrap gap-2 font-ui text-xs">
                  {selectedStudy.stack.map((tool) => (
                    <span
                      key={tool}
                      className={`px-3 py-1 rounded-full border ${
                        isDark ? 'border-[#f4570f]/25 bg-[#11100e]' : 'border-[#1a1815]/15 bg-[#f6f4ef]'
                      }`}
                    >
                      {tool}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-7 pt-5 border-t border-[#f4570f]/15 flex justify-end">
              <a
                href="#contact"
                onClick={() => setSelectedStudy(null)}
                className="w-full sm:w-auto justify-center px-5 py-2.5 rounded-lg bg-[#f4570f] text-white font-ui text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
              >
                Get Similar Results
                <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
