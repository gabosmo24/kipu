// La navegación de Finanzas vive en la barra lateral (grupos), no en pestañas.
// Cada pantalla trae su propio botón de alta arriba, así que aquí no va nada.
export default function FinanzasLayout({ children }: { children: React.ReactNode }) {
  return <div className="w-full">{children}</div>;
}
