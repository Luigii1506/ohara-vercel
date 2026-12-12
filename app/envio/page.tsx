import type { Metadata } from "next";
import EnvioClient from "@/components/shipping/EnvioClient";

export const metadata: Metadata = {
  title: "Datos de envío · Ohara TCG",
  robots: { index: false, follow: false },
};

export default function EnvioPage() {
  return <EnvioClient />;
}
