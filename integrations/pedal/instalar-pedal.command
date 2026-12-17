#!/bin/zsh
# Ohara · instala el pedal / atajos en ESTA Mac (docs/ESCANER_HIT_PEDAL.md → «Otra laptop»).
# Doble clic (o: zsh instalar-pedal.command). Crea ~/Ohara-pedal (ohara.sh + mini-apps para el
# Stream Deck → «Abrir») y guarda la llave en ~/.ohara/live-device.json. Este archivo NO trae la
# llave: la pide al correr. No dispara nada en el stream (solo comprueba la llave con una lectura).

DIR="$HOME/Ohara-pedal"
CONF="$HOME/.ohara/live-device.json"
URL="https://www.oharatcg.com/api/live/device"

echo "Ohara · instalar el pedal en esta Mac"
echo

mkdir -p "$DIR" "$HOME/.ohara" && chmod 700 "$HOME/.ohara"

key_ok() {
  local code
  code=$(curl -s -o /dev/null -w "%{http_code}" -m 15 "$URL" -H "Authorization: Bearer $1")
  [[ $code == 200 ]]
}

KEY=""
if [[ -s "$CONF" ]]; then
  KEY=$(sed -nE 's/.*"key": *"([^"]+)".*/\1/p' "$CONF")
fi
if [[ -n "$KEY" ]] && key_ok "$KEY"; then
  echo "✓ Ya había una llave guardada y funciona."
else
  for try in 1 2 3; do
    echo -n "Pega la llave del pedal (LIVE_DEVICE_KEY de Vercel) y presiona Enter: "
    read -rs KEY < /dev/tty
    echo
    KEY="${KEY//[[:space:]]/}"
    if [[ -z "$KEY" ]]; then
      echo "  (vacía)"
    elif key_ok "$KEY"; then
      break
    else
      echo "✗ Esa llave no la aceptó oharatcg.com. Revisa que sea LIVE_DEVICE_KEY (sin comillas)."
      KEY=""
    fi
  done
  if [[ -z "$KEY" ]]; then
    echo "No instalé nada. Vuelve a abrir este archivo cuando tengas la llave."
    read -r "?Presiona Enter para cerrar…" < /dev/tty
    exit 1
  fi
  (umask 077 && printf '{ "baseUrl": "https://www.oharatcg.com", "key": "%s" }\n' "$KEY" > "$CONF")
  chmod 600 "$CONF"
  echo "✓ Llave guardada en ~/.ohara/live-device.json (solo tu usuario la puede leer)."
fi

# ---- ohara.sh: manda cada acción a /api/live/device ----
cat > "$DIR/ohara.sh" <<'OHARA'
#!/bin/zsh
# Ohara · pedal / atajos: ohara.sh <acción>. La llave sale de ~/.ohara/live-device.json.
URL=https://www.oharatcg.com/api/live/device
K=$(sed -E 's/.*"key": *"([^"]+)".*/\1/' ~/.ohara/live-device.json)
send() { curl -s -m 10 -X POST "$URL" -H "Authorization: Bearer $K" -H "Content-Type: application/json" -d "$1"; }
clip() {
  R=$(send "$1")
  T=$(print -r -- "$R" | sed -nE 's/.*"triggeredAt":"([^"]+)".*/\1/p')
  MS=$(print -r -- "$R" | sed -nE 's/.*"durationMs":([0-9]+).*/\1/p')
  [[ -n $T && -n $MS ]] && { sleep $(( MS / 1000 + 1 )); send "{\"action\":\"end_clip\",\"triggeredAt\":\"$T\"}"; } >/dev/null 2>&1 &!
}
case "$1" in
  despachar) send '{"action":"queue_dispatch"}' ;;
  escanear)  send '{"action":"scan_hit"}' ;;
  deshacer)  send '{"action":"queue_undo"}' ;;
  hit)       send '{"action":"queue_announce","kind":"hit"}' ;;
  confeti)   send '{"action":"confetti"}' ;;
  hype)      send '{"action":"trigger_combo","combo":"hype"}' ;;
  vendido)   send '{"action":"trigger_combo","combo":"sold"}' ;;
  zelda)     clip '{"action":"play_clip","clip":"zelda","confetti":3}' ;;
  risser)    clip '{"action":"play_clip","clip":"risser"}' ;;
  faaa)      clip '{"action":"play_clip","clip":"faaa"}' ;;
  *)         send "$1" ;;
esac >/dev/null
OHARA
chmod +x "$DIR/ohara.sh"
echo "✓ ~/Ohara-pedal/ohara.sh"

# ---- Mini-apps (Stream Deck → Sistema → Abrir) ----
apps=(
  EscanearHit escanear
  Despachar   despachar
  Deshacer    deshacer
  Hit         hit
  Confeti     confeti
  Hype        hype
  Vendido     vendido
  Zelda       zelda
  Risser      risser
  Faaa        faaa
)
for name action in $apps; do
  rm -rf "$DIR/$name.app"
  if osacompile -o "$DIR/$name.app" -e "do shell script quoted form of \"$DIR/ohara.sh\" & \" $action >/dev/null 2>&1\"" 2>/dev/null; then
    echo "✓ $name.app"
  else
    echo "✗ No pude crear $name.app"
  fi
done

echo
echo "Listo. En la app Stream Deck: Sistema → Abrir → elige ~/Ohara-pedal/EscanearHit.app para el pedal."
echo "(EscanearHit = lee la carta del escáner y la pone en el stream; Hit = solo el aviso «Hit» de la fila.)"
open "$DIR"
read -r "?Presiona Enter para cerrar…" < /dev/tty
