import type { Metadata } from "next";
import ProfileClient from "@/components/profile/ProfileClient";

export const metadata: Metadata = {
  title: "Mi perfil · Ohara TCG",
  description: "Tus Berries, tus compras y tus números en Ohara TCG.",
  robots: { index: false, follow: false },
};

export default function PerfilPage() {
  return <ProfileClient />;
}
