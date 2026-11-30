import { useEffect, useRef, useState } from 'react';
import { Asset, type AssetSet } from './ui';
import { formatValue, sensors, type SensorKey } from './model';
/** The exported chart illustration is retained for the exact 24h prototype;
 * live telemetry and other ranges use the interactive data chart. */
export function FigmaTrend({ sensorKey }: { sensorKey: SensorKey }) {
  const sensor = sensors[sensorKey];
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(712);
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const scale = width / 712;
  return (
    <div className="wf-figma-trend">
      <div className="wf-chart-y">
        {[4, 3, 2, 1, 0].map(i => (
          <small key={i}>
            {+(sensor.domain[0] + ((sensor.domain[1] - sensor.domain[0]) * i) / 4).toFixed(1)}
          </small>
        ))}
      </div>
      <div ref={container} className="wf-chart-illustration">
        <div style={{ height: 196 * scale }}>
          <div className="wf-chart-natural" style={{ transform: `scale(${scale})` }}>
            <Asset set={sensor.set as AssetSet} name="imgLine" />
            {sensor.series.map((v, i) => (
              <button
                key={i}
                className="wf-chart-point"
                style={{
                  left: `${(i / 6) * 100}%`,
                  top: `${((sensor.domain[1] - v) / (sensor.domain[1] - sensor.domain[0])) * 100}%`,
                }}
                aria-label={`${String(6 + i * 3).padStart(2, '0')}:00 ${formatValue(sensorKey, v)} ${sensor.unit}`}
              >
                <span>
                  <b>
                    {formatValue(sensorKey, v)} {sensor.unit}
                  </b>
                  <small>{String(6 + i * 3).padStart(2, '0')}:00 • ถัง A</small>
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="wf-chart-x">
          {sensor.series.map((_, i) => (
            <small key={i}>{String(6 + i * 3).padStart(2, '0')}:00</small>
          ))}
        </div>
      </div>
    </div>
  );
}
