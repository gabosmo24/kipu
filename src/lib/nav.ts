import {
  LayoutDashboard,
  Wallet,
  NotebookPen,
  ListTodo,
  CalendarDays,
  type LucideIcon,
} from "lucide-react";

export type NavLink = {
  href: string;
  label: string;
  icon: LucideIcon;
  description: string;
};

// Fuente única de los módulos de Kipu. La usan el sidebar y el dashboard.
export const NAV_LINKS: NavLink[] = [
  {
    href: "/",
    label: "Dashboard",
    icon: LayoutDashboard,
    description: "Tu resumen del día",
  },
  {
    href: "/finanzas",
    label: "Finanzas",
    icon: Wallet,
    description: "Ingresos, gastos y balance",
  },
  {
    href: "/agenda",
    label: "Agenda",
    icon: NotebookPen,
    description: "Citas y compromisos",
  },
  {
    href: "/pendientes",
    label: "Pendientes",
    icon: ListTodo,
    description: "Tareas por hacer",
  },
  {
    href: "/calendario",
    label: "Calendario",
    icon: CalendarDays,
    description: "Vista mensual de todo",
  },
];
