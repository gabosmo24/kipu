import type { Metadata } from "next";
import LoginForm from "@/components/auth/login-form";
import PantallaAuth from "@/components/auth/pantalla-auth";

export const metadata: Metadata = { title: "Entrar · Kipu" };

export default function LoginPage() {
  return (
    <PantallaAuth
      titulo="Kipu"
      pie={{ texto: "¿No tienes cuenta?", href: "/registro", enlace: "Regístrate" }}
    >
      <LoginForm />
    </PantallaAuth>
  );
}
