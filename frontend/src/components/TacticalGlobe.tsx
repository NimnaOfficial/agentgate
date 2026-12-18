import { useEffect, useRef } from "react";
import type { AuditEvent, ExecutionTrace } from "../types.ts";

interface TacticalGlobeProps {
  trace: ExecutionTrace | null;
  events: AuditEvent[];
  loading: boolean;
  authMode: "oidc" | "demo";
  backendOnline: boolean | null;
}

interface SpherePoint {
  x: number;
  y: number;
  z: number;
  density: number;
  isHotspot: boolean;
}

interface ServiceNode {
  id: string;
  label: string;
  lat: number;
  lon: number;
  risk: "low" | "medium" | "high" | "idp";
}

const SERVICE_NODES: ServiceNode[] = [
  { id: "oidc-idp", label: "CHOREO IAM", lat: 24, lon: -52, risk: "idp" },
  { id: "edge-proxy", label: "EDGE-PROXY", lat: -12, lon: -12, risk: "low" },
  { id: "billing-api", label: "BILLING-API", lat: -22, lon: 38, risk: "medium" },
  { id: "auth-gateway", label: "AUTH-GATEWAY", lat: 38, lon: 36, risk: "high" }
];

function latLonToVec(latDeg: number, lonDeg: number) {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  return {
    x: Math.cos(lat) * Math.sin(lon),
    y: Math.sin(lat),
    z: Math.cos(lat) * Math.cos(lon)
  };
}

function buildDotMatrix(count = 1650): SpherePoint[] {
  const pts: SpherePoint[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const x = Math.cos(theta) * radiusAtY;
    const z = Math.sin(theta) * radiusAtY;

    // Multi-frequency sculptural landmass mask (inspired by DataV monochrome dot-matrix globe)
    const land =
      Math.sin(x * 3.1 + 0.4) * Math.cos(y * 2.8 - 0.3) +
      Math.sin(z * 3.7 - y * 2.2) * 0.62 +
      Math.cos(x * 5.2 + z * 4.1) * 0.25;

    if (land > -0.18) {
      const isHotspot = x > 0.16 && y > 0.28 && z > 0.2;
      pts.push({
        x,
        y,
        z,
        density: Math.min(1, Math.max(0.25, (land + 0.18) / 1.4)),
        isHotspot
      });
    }
  }
  return pts;
}

const DOT_MATRIX = buildDotMatrix(1750);

function statusColor(code: number | null): string {
  if (code === 200) return "#10b981";
  if (code === 401) return "#f59e0b";
  if (code === 403) return "#f43f5e";
  if (code === 429) return "#a855f7";
  return "#22d3ee";
}

export function TacticalGlobe({
  trace,
  events,
  loading,
  authMode,
  backendOnline
}: TacticalGlobeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const redrawRef = useRef<(() => void) | null>(null);
  const pulseRef = useRef<{ startedAt: number; code: number; targetService: string }>({
    startedAt: 0,
    code: 200,
    targetService: "auth-gateway"
  });
  const loadingRef = useRef(loading);

  useEffect(() => {
    loadingRef.current = loading;
    redrawRef.current?.();
  }, [loading]);

  useEffect(() => {
    if (!trace) return;
    pulseRef.current = {
      startedAt: performance.now(),
      code: trace.statusCode,
      targetService: trace.targetService ?? "auth-gateway"
    };
    redrawRef.current?.();
  }, [trace]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let angle = 0.18;
    let width = 560;
    let height = 354;

    const rotateY = (x: number, y: number, z: number, a: number) => {
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      return { x: x * ca + z * sa, y, z: -x * sa + z * ca };
    };

    const rotateX = (x: number, y: number, z: number, a: number) => {
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      return { x, y: y * ca - z * sa, z: y * sa + z * ca };
    };

    const drawFrame = (now: number) => {
      if (width <= 0 || height <= 0) return;
      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.52;
      const radius = Math.min(width, height) * 0.4;
      const tilt = 0.22;

      const pulseAge = now - pulseRef.current.startedAt;
      const pulseActive = pulseRef.current.startedAt > 0 && pulseAge < 5000;
      const pulseProgress = pulseActive ? Math.min(1, Math.max(0.18, pulseAge / 1300)) : 0.65;
      const activeColor = statusColor(pulseActive ? pulseRef.current.code : null);

      // 1. Deep 3D obsidian sphere body + subtle silver rim halo
      const rimGrad = ctx.createRadialGradient(
        cx - radius * 0.24,
        cy - radius * 0.24,
        radius * 0.15,
        cx,
        cy,
        radius * 1.06
      );
      rimGrad.addColorStop(0, "rgba(38, 44, 62, 0.36)");
      rimGrad.addColorStop(0.58, "rgba(10, 12, 18, 0.84)");
      rimGrad.addColorStop(0.94, "rgba(180, 198, 224, 0.16)");
      rimGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.05, 0, Math.PI * 2);
      ctx.fill();

      // 2. Outer calibrated aerospace compass ring + degree ticks
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.01, 0, Math.PI * 2);
      ctx.stroke();

      for (let deg = 0; deg < 360; deg += 15) {
        const rad = (deg * Math.PI) / 180;
        const inner = radius * (deg % 45 === 0 ? 1.04 : 1.055);
        const outer = radius * 1.085;
        ctx.strokeStyle =
          deg % 90 === 0 ? "rgba(34, 211, 238, 0.55)" : "rgba(255, 255, 255, 0.16)";
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rad) * inner, cy + Math.sin(rad) * inner);
        ctx.lineTo(cx + Math.cos(rad) * outer, cy + Math.sin(rad) * outer);
        ctx.stroke();
      }

      // Dashed outer telemetry orbit ring
      ctx.setLineDash([2, 5]);
      ctx.strokeStyle = loadingRef.current
        ? "rgba(34, 211, 238, 0.65)"
        : pulseActive
          ? `${activeColor}aa`
          : "rgba(255, 255, 255, 0.18)";
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.13, -angle * 0.5, -angle * 0.5 + Math.PI * 1.72);
      ctx.stroke();
      ctx.restore();

      // 3. Crisp latitude & longitude wireframe graticule
      ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 0.75;
      for (let lat = -60; lat <= 60; lat += 30) {
        const latRad = (lat * Math.PI) / 180;
        const rLat = Math.cos(latRad);
        const yLat = Math.sin(latRad);
        ctx.beginPath();
        let started = false;
        for (let step = 0; step <= 60; step++) {
          const lon = (step / 60) * Math.PI * 2;
          const p1 = rotateY(Math.cos(lon) * rLat, yLat, Math.sin(lon) * rLat, angle);
          const p = rotateX(p1.x, p1.y, p1.z, tilt);
          if (p.z > -0.05) {
            const sx = cx + p.x * radius;
            const sy = cy - p.y * radius;
            if (!started) {
              ctx.moveTo(sx, sy);
              started = true;
            } else {
              ctx.lineTo(sx, sy);
            }
          } else {
            started = false;
          }
        }
        ctx.stroke();
      }

      for (let lonDeg = 0; lonDeg < 180; lonDeg += 30) {
        const lon = (lonDeg * Math.PI) / 180;
        ctx.beginPath();
        let started = false;
        for (let step = 0; step <= 60; step++) {
          const t = (step / 60) * Math.PI * 2;
          const vx = Math.cos(t) * Math.cos(lon);
          const vy = Math.sin(t);
          const vz = Math.cos(t) * Math.sin(lon);
          const p1 = rotateY(vx, vy, vz, angle);
          const p = rotateX(p1.x, p1.y, p1.z, tilt);
          if (p.z > -0.05) {
            const sx = cx + p.x * radius;
            const sy = cy - p.y * radius;
            if (!started) {
              ctx.moveTo(sx, sy);
              started = true;
            } else {
              ctx.lineTo(sx, sy);
            }
          } else {
            started = false;
          }
        }
        ctx.stroke();
      }

      // 4. Sculptural dot-matrix globe + glowing amber/gold DataV telemetry cluster
      for (const pt of DOT_MATRIX) {
        const p1 = rotateY(pt.x, pt.y, pt.z, angle);
        const p = rotateX(p1.x, p1.y, p1.z, tilt);
        if (p.z < -0.12) continue;

        const depth = (p.z + 0.15) / 1.15;
        const sx = cx + p.x * radius;
        const sy = cy - p.y * radius;
        const dotSize = 1.15 + depth * pt.density * 1.45;

        if (pt.isHotspot && p.z > 0.08) {
          const hotColor =
            pulseActive && pulseRef.current.code === 403
              ? `rgba(244, 63, 94, ${(0.55 + depth * 0.45).toFixed(2)})`
              : pulseActive && pulseRef.current.code === 429
                ? `rgba(168, 85, 247, ${(0.55 + depth * 0.45).toFixed(2)})`
                : pulseActive && pulseRef.current.code === 200
                  ? `rgba(251, 191, 36, ${(0.55 + depth * 0.45).toFixed(2)})`
                  : `rgba(245, 158, 11, ${(0.52 + depth * 0.48).toFixed(2)})`;
          ctx.fillStyle = hotColor;
          ctx.fillRect(sx - dotSize * 0.7, sy - dotSize * 0.7, dotSize * 1.5, dotSize * 1.5);

          // Tiny vertical micro-bars radiating out of the hotspot cluster (signature DataV aesthetic!)
          if (pt.density > 0.72) {
            const barLen = 6 + pt.density * 14;
            const dx = sx - cx;
            const dy = sy - cy;
            const len = Math.hypot(dx, dy) || 1;
            ctx.strokeStyle = hotColor;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx + (dx / len) * barLen, sy + (dy / len) * barLen);
            ctx.stroke();
          }
        } else {
          const alpha = Math.min(0.92, Math.max(0.14, depth * (0.35 + pt.density * 0.58)));
          ctx.fillStyle = `rgba(241, 245, 249, ${alpha.toFixed(2)})`;
          ctx.fillRect(sx - dotSize * 0.5, sy - dotSize * 0.5, dotSize, dotSize);
        }
      }

      // 5. Project governed service nodes + animated orbital policy arcs
      const projectedNodes = SERVICE_NODES.map((node) => {
        const v = latLonToVec(node.lat, node.lon);
        const p1 = rotateY(v.x, v.y, v.z, angle * 0.35);
        const p = rotateX(p1.x, p1.y, p1.z, tilt);
        return {
          ...node,
          sx: cx + p.x * radius,
          sy: cy - p.y * radius,
          z: p.z
        };
      });

      const idpNode = projectedNodes[0];
      for (let i = 1; i < projectedNodes.length; i++) {
        const target = projectedNodes[i];
        const isTargeted =
          pulseActive && pulseRef.current.targetService === target.id;
        const arcColor = isTargeted
          ? activeColor
          : target.risk === "high"
            ? "rgba(244, 63, 94, 0.48)"
            : target.risk === "medium"
              ? "rgba(245, 158, 11, 0.45)"
              : "rgba(34, 211, 238, 0.48)";

        const mx = (idpNode.sx + target.sx) * 0.5;
        const my = (idpNode.sy + target.sy) * 0.5 - radius * 0.42;

        ctx.save();
        ctx.strokeStyle = arcColor;
        ctx.lineWidth = isTargeted ? 2 : 1.1;
        if (!isTargeted) ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(idpNode.sx, idpNode.sy);
        ctx.quadraticCurveTo(mx, my, target.sx, target.sy);
        ctx.stroke();

        // Moving telemetry packet along the arc
        const t = isTargeted ? pulseProgress : ((now * 0.0003 + i * 0.33) % 1);
        const inv = 1 - t;
        const px = inv * inv * idpNode.sx + 2 * inv * t * mx + t * t * target.sx;
        const py = inv * inv * idpNode.sy + 2 * inv * t * my + t * t * target.sy;
        ctx.fillStyle = isTargeted ? activeColor : "#f8fafc";
        ctx.beginPath();
        ctx.arc(px, py, isTargeted ? 3.5 : 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 6. Signature DataV laser spike projecting outward from active target service
      const targetNode =
        projectedNodes.find((n) => n.id === pulseRef.current.targetService) ??
        projectedNodes[3];

      if (targetNode) {
        const spikeLength =
          (pulseActive && pulseRef.current.code === 403 ? 0.62 : 0.44) * radius;
        const dx = targetNode.sx - cx;
        const dy = targetNode.sy - cy;
        const len = Math.hypot(dx, dy) || 1;
        const ex = targetNode.sx + (dx / len) * spikeLength;
        const ey = targetNode.sy + (dy / len) * spikeLength;

        const spikeColor = pulseActive ? activeColor : "#f43f5e";
        ctx.save();
        ctx.strokeStyle = spikeColor;
        ctx.lineWidth = pulseActive ? 2.2 : 1.5;
        ctx.shadowColor = spikeColor;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(targetNode.sx, targetNode.sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(ex, ey, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 7. Service beacons & crisp monospace callouts
      for (const node of projectedNodes) {
        const isTargeted =
          pulseActive && pulseRef.current.targetService === node.id;
        const nodeColor =
          node.risk === "idp"
            ? "#22d3ee"
            : node.risk === "high"
              ? "#f43f5e"
              : node.risk === "medium"
                ? "#f59e0b"
                : "#10b981";

        if (isTargeted) {
          ctx.save();
          ctx.strokeStyle = activeColor;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(node.sx, node.sy, 7 + pulseProgress * 12, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        ctx.fillStyle = nodeColor;
        ctx.fillRect(node.sx - 3, node.sy - 3, 6, 6);

        ctx.font = "700 9.5px 'JetBrains Mono', ui-monospace, monospace";
        const textW = ctx.measureText(node.label).width;
        ctx.fillStyle = "rgba(2, 2, 4, 0.72)";
        ctx.fillRect(node.sx + 7, node.sy - 7, textW + 6, 13);
        ctx.fillStyle = "#f8fafc";
        ctx.fillText(node.label, node.sx + 10, node.sy + 3);
      }

      // 8. Amber perimeter lockdown ring on HTTP 401
      if (pulseActive && pulseRef.current.code === 401) {
        ctx.save();
        ctx.strokeStyle = "rgba(245, 158, 11, 0.85)";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 1.07, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      width = rect.width;
      height = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawFrame(performance.now());
    };

    redrawRef.current = () => drawFrame(performance.now());

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const tick = (now: number) => {
      drawFrame(now);
      if (!prefersReduced) {
        angle += loadingRef.current ? 0.012 : 0.0028;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    if (!prefersReduced) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      redrawRef.current = null;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const latestEvent = events[0];
  const lastStatus = trace?.statusCode ?? latestEvent?.statusCode ?? null;
  const lastTool = trace?.tool ?? latestEvent?.tool ?? "STANDBY";
  const lastTarget = trace?.targetService ?? latestEvent?.targetService ?? "edge-proxy";
  const lastReq = trace?.requestId ?? latestEvent?.requestId ?? "—";

  return (
    <div className="globe-stage" aria-label="AgentGate Orbital Zero-Trust Policy Core">
      <div className="globe-hud-tl mono">
        <div className="hud-stream-line">
          <span className="hud-tag">&lt;AG_CORE//v1.0&gt;</span>{" "}
          <span className={backendOnline ? "tone-ok" : "tone-deny"}>
            {backendOnline ? "LINK_LOCKED" : "LINK_OFFLINE"}
          </span>
        </div>
        <div className="hud-stream-line">
          <span>AUTH_POSTURE:</span>{" "}
          <span className={authMode === "oidc" ? "tone-cyan" : "tone-warn"}>
            {authMode.toUpperCase()}
          </span>
        </div>
        <div className="hud-stream-line">
          <span>REQ_ID:</span> <span className="hud-bright">{lastReq.slice(0, 12)}</span>
        </div>
        <div className="hud-stream-line">
          <span>ROUTE:</span>{" "}
          <span className="hud-bright">
            {lastTool} → {lastTarget}
          </span>
        </div>
      </div>

      <div className="globe-hud-tr mono">
        <span className="hud-k">LAST VERDICT</span>
        <strong
          className={`hud-verdict ${
            lastStatus === 200
              ? "tone-ok"
              : lastStatus === 401
                ? "tone-warn"
                : lastStatus === 403
                  ? "tone-deny"
                  : lastStatus === 429
                    ? "tone-purple"
                    : "tone-cyan"
          }`}
        >
          {loading ? "EVALUATING" : lastStatus ? `HTTP ${lastStatus}` : "READY"}
        </strong>
      </div>

      <canvas ref={canvasRef} className="globe-canvas" />

      <div className="globe-hud-bl mono">
        <span>ORBITAL POLICY BOUNDARY</span>
        <span className="hud-sep">|</span>
        <span>3 GOVERNED SERVICES</span>
        <span className="hud-sep">|</span>
        <span>JWKS + RBAC + QUOTA</span>
      </div>
    </div>
  );
}
