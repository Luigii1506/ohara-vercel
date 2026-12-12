import type { Metadata } from "next";
import EnvioClient from "@/components/shipping/EnvioClient";

export const metadata: Metadata = {
  title: "Datos de envío · Ohara TCG",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function EnvioTokenPage({ params }: { params: { token: string } }) {
  return <EnvioClient token={params.token} />;
}
