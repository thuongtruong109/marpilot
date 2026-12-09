'use client';

import { useEffect, useRef } from 'react';
import Chart, { type ChartConfiguration } from 'chart.js/auto';

interface ChartCanvasProps {
  config: ChartConfiguration;
  className?: string;
  ariaLabel?: string;
}

export function ChartCanvas({
  config,
  className = 'h-64',
  ariaLabel,
}: ChartCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);
  const typeRef = useRef<ChartConfiguration['type'] | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
        window.matchMedia?.('print').matches);

    const effectiveConfig: ChartConfiguration = reducedMotion
      ? {
          ...config,
          options: {
            ...config.options,
            animation: false,
          },
        }
      : config;

    // Performance: update in-place when chart type is unchanged instead of destroying/recreating
    if (chartRef.current && typeRef.current === effectiveConfig.type) {
      chartRef.current.data = effectiveConfig.data;
      if (effectiveConfig.options) {
        chartRef.current.options = effectiveConfig.options;
      }
      chartRef.current.update('none');
    } else {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
      chartRef.current = new Chart(canvas, effectiveConfig);
      typeRef.current = effectiveConfig.type;
    }

    const finishForPrint = () => {
      chartRef.current?.stop();
      chartRef.current?.update('none');
    };
    window.addEventListener('beforeprint', finishForPrint);

    return () => {
      window.removeEventListener('beforeprint', finishForPrint);
    };
  }, [config]);

  useEffect(() => {
    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
        typeRef.current = null;
      }
    };
  }, []);

  return (
    <div className={`relative w-full ${className}`}>
      <canvas ref={canvasRef} aria-label={ariaLabel} role="img" />
    </div>
  );
}
