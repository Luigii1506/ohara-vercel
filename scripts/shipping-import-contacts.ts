/**
 * Teléfonos y correos de los compradores desde un Excel del dueño («clientes palmstreet.xlsx»:
 * Usuario Palmstreet · Nombre completo · Teléfono · Correo). Palmstreet no los da en la dirección.
 *
 *   npm run shipping:import-contacts -- --file=/ruta/clientes.xlsx [--dry]
 *
 * - Con dirección guardada: solo llena teléfono/correo vacíos. Un teléfono DISTINTO al guardado no se
 *   pisa: se lista para que el dueño decida.
 * - Solo con la dirección de Palmstreet: guarda su dirección (Palmstreet manda, merge.ts) con ese
 *   teléfono/correo, `verifiedBy: "owner"`. La colonia solo si es oficial de su C.P.; si no, vacía y el
 *   panel la pide como siempre.
 * - Sin dirección todavía: se lista; volver a correrlo cuando la extensión lea su dirección.
 * Se puede correr las veces que sea (no duplica ni cambia lo que ya está).
 */
import "dotenv/config";
import * as XLSX from "xlsx";
import prisma from "@/lib/prisma";
import { EMAIL_RE, LIMITS, normalizePhone } from "@/lib/shipping/address";
import { matchColonia } from "@/lib/shipping/colonia";
import { palmstreetAddress, palmstreetFirst } from "@/lib/shipping/merge";
import { lookupPostalCode } from "@/lib/shipping/postal";

const PLATFORM = "palmstreet";
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const dry = process.argv.includes("--dry");
const plain = (text: string) => text.replace(/^@+/, "").trim().toLowerCase();

async function main() {
  const file = arg("file");
  if (!file) throw new Error("Falta --file=/ruta/clientes.xlsx");
  const book = XLSX.readFile(file);
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]], { defval: null });

  const [identities, snapshots, saved] = await Promise.all([
    prisma.customerIdentity.findMany({ where: { key: { startsWith: "ps:" } }, select: { key: true, label: true, customerId: true } }),
    prisma.platformShippingSnapshot.findMany({ where: { platform: PLATFORM } }),
    prisma.shippingAddress.findMany({ where: { platform: PLATFORM } }),
  ]);
  const snapBy = new Map(snapshots.map((s) => [s.buyerKey, s]));
  const savedBy = new Map(saved.map((s) => [s.buyerKey, s]));

  const report = { filled: [] as string[], created: [] as string[], same: 0, conflicts: [] as string[], noAddress: [] as string[], unknown: [] as string[], invalid: [] as string[] };
  const done = new Set<string>();

  for (const row of rows) {
    const username = String(row["Usuario Palmstreet"] ?? "").trim();
    if (!username) continue;
    const rawPhone = row["Teléfono"];
    const phone = rawPhone == null ? "" : normalizePhone(rawPhone);
    const rawEmail = String(row["Correo"] ?? "").trim().toLowerCase();
    const email = rawEmail && EMAIL_RE.test(rawEmail) && rawEmail.length <= LIMITS.email ? rawEmail : null;
    if (rawEmail && !email) report.invalid.push(`${username}: correo «${rawEmail}»`);
    if (phone && phone.length !== 10) report.invalid.push(`${username}: teléfono «${String(rawPhone)}»`);
    const goodPhone = phone.length === 10 ? phone : null;
    if (!goodPhone && !email) continue;

    const customerIds = new Set(identities.filter((i) => plain(i.label) === plain(username)).map((i) => i.customerId));
    if (!customerIds.size) {
      report.unknown.push(username);
      continue;
    }
    const keys = identities.filter((i) => customerIds.has(i.customerId)).map((i) => i.key.slice(3));
    const current = keys.map((k) => savedBy.get(k)).find(Boolean);
    if (current) {
      if (done.has(current.buyerKey)) continue;
      done.add(current.buyerKey);
      if (goodPhone && current.phone && current.phone !== goodPhone) {
        report.conflicts.push(`${username}: guardado …${current.phone.slice(-4)} · Excel …${goodPhone.slice(-4)}`);
      }
      const data: { phone?: string; email?: string } = {};
      if (goodPhone && !current.phone) data.phone = goodPhone;
      if (email && !current.email) data.email = email;
      if (!Object.keys(data).length) {
        report.same += 1;
        continue;
      }
      if (!dry) await prisma.shippingAddress.update({ where: { id: current.id }, data });
      report.filled.push(`${username} (${Object.keys(data).join(", ")})`);
      continue;
    }

    const snapshot = keys.map((k) => snapBy.get(k)).find(Boolean);
    if (!snapshot) {
      report.noAddress.push(username);
      continue;
    }
    if (done.has(snapshot.buyerKey)) continue;
    done.add(snapshot.buyerKey);
    const catalog = (await lookupPostalCode(snapshot.postalCode).catch(() => null))?.colonias ?? [];
    const address = palmstreetFirst(palmstreetAddress(snapshot), null, catalog);
    const colonia = matchColonia(catalog, address.colonia) ?? "";
    if (!dry) {
      await prisma.shippingAddress.create({
        data: {
          platform: PLATFORM,
          buyerKey: snapshot.buyerKey,
          username: snapshot.username,
          userId: snapshot.userId,
          verifiedBy: "owner",
          recipientName: address.recipientName,
          phone: goodPhone ?? "",
          email,
          postalCode: address.postalCode,
          state: address.state,
          city: address.city,
          colonia,
          street: address.street,
          interior: address.interior ?? null,
          references: address.references ?? null,
        },
      });
    }
    report.created.push(`${username}${colonia ? "" : " (falta colonia)"}`);
  }

  const list = (title: string, items: string[]) => items.length && console.log(`\n${title} (${items.length}):\n  ${items.join("\n  ")}`);
  console.log(dry ? "— PRUEBA: no se guardó nada —" : "— Guardado —");
  console.log(`Ya estaban iguales: ${report.same}`);
  list("Llenados en su dirección guardada", report.filled);
  list("Dirección de Palmstreet guardada con su teléfono", report.created);
  list("Teléfono distinto al guardado (no se cambió)", report.conflicts);
  list("Sin dirección todavía (volver a correr después)", report.noAddress);
  list("No encontré ese usuario", report.unknown);
  list("Datos que no se entienden", report.invalid);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
