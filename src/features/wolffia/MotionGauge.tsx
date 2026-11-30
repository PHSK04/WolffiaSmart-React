import { useEffect, useState, useId } from 'react';
import { sensors, type SensorKey } from './model';

/** The ring follows the reading; decorative motion never changes sensor values. */
export function MotionGauge({
  sensorKey,
  value,
  thresholds,
}: {
  sensorKey: SensorKey;
  value: number | null;
  thresholds?: [number, number];
}) {
  const sensor = sensors[sensorKey];
  const clipId = useId();
  const gradientId = useId();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const fraction =
    value === null
      ? 0
      : Math.max(0, Math.min(1, (value - sensor.domain[0]) / (sensor.domain[1] - sensor.domain[0])));
  const angle = ((135 + fraction * 270) * Math.PI) / 180;
  const [d0, d1] = sensor.domain;
  const toAngle = (v: number) =>
    ((135 + Math.max(0, Math.min(1, (v - d0) / (d1 - d0))) * 270) * Math.PI) / 180;
  const at = (a: number, r: number) => [100 + r * Math.cos(a), 96 + r * Math.sin(a)] as const;
  const arc = (from: number, to: number, r: number) => {
    const [a, b] = [toAngle(from), toAngle(to)];
    const [x1, y1] = at(a, r);
    const [x2, y2] = at(b, r);
    return `M ${x1} ${y1} A ${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${x2} ${y2}`;
  };
  const inRange = thresholds && value !== null && value >= thresholds[0] && value <= thresholds[1];
  // Draw from the minimum at bottom-left, clockwise through the top.
  // Use the same geometry for the track, fill, ticks, and reading marker.
  const path = arc(d0, d1, 78);
  const fillPath = arc(d0, d0 + fraction * (d1 - d0), 78);
  return (
    <svg
      className={`wf-motion-gauge ${value === null ? 'is-empty' : ''}`}
      viewBox="0 0 200 180"
      aria-hidden="true"
      style={{ color: sensor.color }}
    >
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="50%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#2855f5" />
          <stop offset="32%" stopColor="#22b8f0" />
          <stop offset="62%" stopColor="#ffd36a" />
          <stop offset="100%" stopColor="#ff7629" />
        </linearGradient>
        <clipPath id={clipId}>
          <circle cx="100" cy="96" r="61" />
        </clipPath>
      </defs>
      {value !== null && (
        <g clipPath={`url(#${clipId})`} className="wf-liquid">
          <path
            className="wf-liquid-back"
            d="M-140 123 Q-110 111 -80 123 T-20 123 T40 123 T100 123 T160 123 T220 123 T280 123 V180 H-140Z"
          />
          <path
            className="wf-liquid-front"
            d="M-140 130 Q-110 118 -80 130 T-20 130 T40 130 T100 130 T160 130 T220 130 T280 130 V180 H-140Z"
          />
        </g>
      )}
      <circle className="wf-gauge-halo" cx="100" cy="96" r="63" />
      <path d={path} className="wf-gauge-track" />
      {fraction > 0 && (
        <path
          d={fillPath}
          className="wf-gauge-fill"
          style={{ stroke: sensorKey === 'temperature' ? `url(#${gradientId})` : sensor.color }}
        />
      )}
      {thresholds && (
        <g className="wf-gauge-scale">
          {Array.from({ length: 21 }, (_, i) => {
            const a = ((135 + i * 13.5) * Math.PI) / 180;
            const [x1, y1] = at(a, 90);
            const [x2, y2] = at(a, i % 5 ? 93 : 96);
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={i % 5 ? 'minor' : 'major'} />;
          })}
          <path
            d={arc(thresholds[0], thresholds[1], 101)}
            className={`wf-gauge-band ${inRange ? 'ok' : ''}`}
          />
          {thresholds.map((t, i) => {
            const a = toAngle(t);
            const [nx1, ny1] = at(a, 70);
            const [nx2, ny2] = at(a, 86);
            const [tx1, ty1] = at(a, 88);
            const [tx2, ty2] = at(a, 104);
            const [lx, ly] = at(a, 115);
            return (
              <g key={i} className="wf-gauge-threshold">
                <line x1={nx1} y1={ny1} x2={nx2} y2={ny2} className="notch" />
                <line x1={tx1} y1={ty1} x2={tx2} y2={ty2} className="mark" />
                <text x={lx} y={ly}>
                  {t}
                </text>
              </g>
            );
          })}
        </g>
      )}
      {value !== null && (
        <g className="wf-gauge-tip" style={{ opacity: ready ? 1 : 0 }}>
          <circle
            cx={100 + 78 * Math.cos(angle)}
            cy={96 + 78 * Math.sin(angle)}
            r="9"
            className="wf-gauge-beacon"
          />
          <circle
            cx={100 + 78 * Math.cos(angle)}
            cy={96 + 78 * Math.sin(angle)}
            r="6"
            className="wf-gauge-ripple"
          />
          <circle cx={100 + 78 * Math.cos(angle)} cy={96 + 78 * Math.sin(angle)} r="4" fill="white" />
        </g>
      )}
    </svg>
  );
}
