import { type PointerEvent } from "react";

/**
 * An interactive TABO-style semicircle. The numeric input remains the
 * canonical saved value; this dial is a second, accessible way to set it.
 */
export function OpticalAxisGoniometer({
  id,
  value,
  disabled,
  mirrored = false,
  onChange,
}: {
  id: string;
  value: string | number | boolean | null | undefined;
  disabled?: boolean;
  /** International notation mirrors the left-eye scale only. */
  mirrored?: boolean;
  onChange: (axis: number) => void;
}) {
  const axis = Number.isFinite(Number(value)) ? Math.min(180, Math.max(0, Number(value))) : 0;
  const displayAxis = mirrored ? 180 - axis : axis;
  const angle = (displayAxis * Math.PI) / 180;
  const pointerX = 150 + 102 * Math.cos(angle);
  const pointerY = 142 - 102 * Math.sin(angle);
  const chooseAxis = (event: PointerEvent<SVGSVGElement>) => {
    if (disabled) return;
    const svg = event.currentTarget;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const local = point.matrixTransform(matrix.inverse());
    if (local.y > 150) return;
    const selected = Math.round(Math.max(0, Math.min(180, Math.atan2(142 - local.y, local.x - 150) * 180 / Math.PI)));
    onChange(mirrored ? 180 - selected : selected);
  };

  return <div className="mx-auto w-full max-w-[310px]">
    <svg
      id={id}
      viewBox="0 0 300 170"
      role="slider"
      aria-label="Axis goniometer"
      aria-valuemin={0}
      aria-valuemax={180}
      aria-valuenow={axis}
      tabIndex={disabled ? -1 : 0}
      className="w-full touch-none cursor-crosshair outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      onPointerDown={chooseAxis}
      onKeyDown={(event) => {
        if (disabled) return;
        if (event.key === "ArrowLeft" || event.key === "ArrowDown") { event.preventDefault(); onChange(Math.max(0, axis - 1)); }
        if (event.key === "ArrowRight" || event.key === "ArrowUp") { event.preventDefault(); onChange(Math.min(180, axis + 1)); }
      }}
    >
      <path d="M30 142 A120 120 0 0 1 270 142 L30 142 M54 142 A96 96 0 0 1 246 142 M72 142 A78 78 0 0 1 228 142" fill="none" stroke="currentColor" strokeOpacity=".7" />
      {Array.from({ length: 37 }, (_, index) => index * 5).map((tick) => {
        const radians = (tick * Math.PI) / 180;
        const outerX = 150 + 120 * Math.cos(radians);
        const outerY = 142 - 120 * Math.sin(radians);
        const innerRadius = tick % 10 === 0 ? 77 : 96;
        const innerX = 150 + innerRadius * Math.cos(radians);
        const innerY = 142 - innerRadius * Math.sin(radians);
        const shown = mirrored ? 180 - tick : tick;
        return <g key={tick}>
          <line x1={outerX} y1={outerY} x2={innerX} y2={innerY} stroke="currentColor" strokeOpacity=".65" />
          {tick % 10 === 0 && <text x={150 + 137 * Math.cos(radians)} y={146 - 137 * Math.sin(radians)} textAnchor="middle" fontSize="9" fill="currentColor">{shown}</text>}
        </g>;
      })}
      <line x1="150" y1="142" x2={pointerX} y2={pointerY} stroke="hsl(var(--primary))" strokeWidth="3" />
      <circle cx="150" cy="142" r="4" fill="currentColor" />
    </svg>
    <p className="sr-only">Use the arrow keys or select an axis on the dial.</p>
  </div>;
}
