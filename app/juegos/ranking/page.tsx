import { redirect } from "next/navigation";

/** Para compartirlo: oharatcg.com/juegos/ranking. Vive dentro de /juegos porque tener esa página abierta es estar en la Sala. */
export default function GameRankingPage() {
  redirect("/juegos?ver=ranking");
}
