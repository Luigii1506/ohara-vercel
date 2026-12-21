import type { Metadata } from "next";
import CanjeClient from "@/components/canje/CanjeClient";

export const metadata: Metadata = {
  title: "Canje de Berries · Ohara TCG",
  description: "Cambia tus Berries de Ohara TCG por premios.",
};

export default function CanjePage() {
  return <CanjeClient />;
}
