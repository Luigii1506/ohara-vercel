import type { Metadata } from "next";
import TransfersClient from "@/components/transfers/TransfersClient";

export const metadata: Metadata = {
  title: "Intercambios · Ohara TCG",
  description: "Dale cartas a otra persona del live de Ohara TCG: elige las cartas y a quién.",
  robots: { index: false, follow: false },
};

export default function IntercambiosPage() {
  return <TransfersClient />;
}
