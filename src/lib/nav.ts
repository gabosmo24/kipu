import {
  LayoutDashboard,
  Bell,
  Wallet,
  NotebookPen,
  ListTodo,
  CalendarDays,
  FolderKanban,
  CreditCard,
  Landmark,
  CalendarClock,
  ArrowDownLeft,
  ArrowUpRight,
  HandCoins,
  TrendingUp,
  PiggyBank,
  LineChart,
  BarChart3,
  Repeat,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";

export type NavLink = {
  href: string;
  label: string;
  icon: LucideIcon;
  description: string;
};

// Módulos de primer nivel (los usa el dashboard para los accesos).
export const NAV_LINKS: NavLink[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, description: "Tu resumen del día" },
  { href: "/alertas", label: "Alertas", icon: Bell, description: "Historial de avisos" },
  { href: "/finanzas", label: "Finanzas", icon: Wallet, description: "Ingresos, gastos y balance" },
  { href: "/agenda", label: "Agenda", icon: NotebookPen, description: "Citas y compromisos" },
  { href: "/pendientes", label: "Pendientes", icon: ListTodo, description: "Tareas y proyectos" },
  { href: "/proyectos", label: "Proyectos", icon: FolderKanban, description: "Agrupa tus pendientes" },
  { href: "/calendario", label: "Calendario", icon: CalendarDays, description: "Vista mensual de todo" },
];

// Grupos de la barra lateral (estructura tomada de hermes: grupos colapsables).
export type NavGroup = { id: string; label: string; items: NavLink[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "finanzas",
    label: "Finanzas",
    items: [
      { href: "/finanzas", label: "Cuentas", icon: Wallet, description: "Tus cuentas y patrimonio" },
      { href: "/finanzas/tarjetas", label: "Tarjetas", icon: CreditCard, description: "Tarjetas de crédito" },
      { href: "/finanzas/creditos", label: "Créditos", icon: Landmark, description: "Préstamos" },
      { href: "/finanzas/msi", label: "MSI", icon: CalendarClock, description: "Compras a meses" },
      { href: "/finanzas/ingresos", label: "Ingresos", icon: ArrowDownLeft, description: "Fuentes de ingreso" },
      { href: "/finanzas/egresos", label: "Egresos", icon: ArrowUpRight, description: "Gastos, recurrentes y pronóstico" },
      { href: "/finanzas/cobrar", label: "Por cobrar", icon: HandCoins, description: "Lo que te deben" },
    ],
  },
  {
    id: "planeacion",
    label: "Planeación",
    items: [
      { href: "/finanzas/flujo", label: "Flujo", icon: TrendingUp, description: "Proyección semanal" },
      { href: "/finanzas/presupuesto", label: "Presupuesto", icon: PiggyBank, description: "Presupuesto y objetivos" },
      { href: "/finanzas/pronosticos", label: "Pronósticos", icon: LineChart, description: "Estimado vs real" },
      { href: "/finanzas/analisis", label: "Análisis", icon: BarChart3, description: "Histórico" },
      { href: "/finanzas/pagos", label: "Pagos", icon: CalendarClock, description: "Agenda de pagos" },
    ],
  },
  {
    id: "gestion",
    label: "Gestión",
    items: [
      { href: "/finanzas/recurrentes", label: "Recurrentes", icon: Repeat, description: "Gastos fijos" },
      { href: "/finanzas/saldos", label: "Actualizar saldos", icon: RefreshCw, description: "Captura de saldos" },
    ],
  },
];
