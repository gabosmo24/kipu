// Barra de progreso segmentada: una sección por mensualidad. Las pagadas van
// en acento, las restantes en gris. Ej. 12 meses → 12 secciones.
export default function SegmentedBar({ total, paid }: { total: number; paid: number }) {
  const n = Math.max(0, Math.min(total, 120)); // tope de seguridad
  return (
    <div className="flex gap-0.5" aria-label={`${paid} de ${total} pagadas`}>
      {Array.from({ length: n }).map((_, i) => (
        <div
          key={i}
          className={`h-2 flex-1 rounded-[2px] ${i < paid ? "bg-accent" : "bg-surface-2"}`}
        />
      ))}
    </div>
  );
}
