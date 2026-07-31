import type { Metadata } from "next";
import RegistroForm from "@/components/auth/registro-form";
import PantallaAuth from "@/components/auth/pantalla-auth";

export const metadata: Metadata = { title: "Crear cuenta · Kipu" };

export default function RegistroPage() {
  return (
    <PantallaAuth
      titulo="Crea tu Kipu"
      pie={{ texto: "¿Ya tienes cuenta?", href: "/login", enlace: "Inicia sesión" }}
    >
      <RegistroForm />
    </PantallaAuth>
  );
}
