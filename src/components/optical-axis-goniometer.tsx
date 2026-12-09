import { Label } from "@/components/ui/label";

/** Accessible dynamic angle control kept alongside the numeric axis field. */
export function OpticalAxisGoniometer({ id, value, disabled, onChange }: { id: string; value: string | number | null | undefined; disabled?: boolean; onChange: (axis: number) => void }) {
  const axis = Number.isFinite(Number(value)) ? Math.min(180, Math.max(0, Number(value))) : 0;
  const radians = ((axis - 90) * Math.PI) / 180;
  const x = 50 + 39 * Math.cos(radians);
  const y = 50 + 39 * Math.sin(radians);
  return <div className="mt-2 rounded-md border bg-muted/30 p-2">
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 100 100" className="h-16 w-16 shrink-0" aria-hidden="true">
        <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" opacity=".22" strokeWidth="2" />
        {[0, 45, 90, 135].map((tick) => { const r = ((tick - 90) * Math.PI) / 180; return <line key={tick} x1={50 + 35 * Math.cos(r)} y1={50 + 35 * Math.sin(r)} x2={50 + 42 * Math.cos(r)} y2={50 + 42 * Math.sin(r)} stroke="currentColor" strokeWidth="2" />; })}
        <line x1="50" y1="50" x2={x} y2={y} stroke="currentColor" strokeWidth="3" />
        <circle cx="50" cy="50" r="3" fill="currentColor" />
      </svg>
      <div className="min-w-0 flex-1 space-y-1">
        <Label htmlFor={id} className="text-xs">Axis goniometer: {axis}°</Label>
        <input id={id} type="range" min="0" max="180" step="1" value={axis} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} className="w-full accent-primary" />
        <div className="flex justify-between text-[10px] text-muted-foreground"><span>0°</span><span>90°</span><span>180°</span></div>
      </div>
    </div>
  </div>;
}
