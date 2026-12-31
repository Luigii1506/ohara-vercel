# Ohara × Logitech MX Creative Keypad

Controla el live (contadores, efectos, limpiar escenas…) con los botones
físicos del Logitech, desde cualquier app y sin abrir el navegador.

```
Botón del Logitech → plugin "Ohara" → POST /api/live/device → mismo efecto que el Live Desk
                                                         → el overlay (OBS) se actualiza solo
```

## 1. Servidor (una sola vez)

1. Genera una llave secreta:
   ```bash
   openssl rand -hex 32
   ```
2. Agrégala en Vercel como variable de entorno **`LIVE_DEVICE_KEY`** (Production) y
   vuelve a desplegar.
3. Esa misma llave va en la compu del Logitech (paso 2). No la compartas: con ella
   se pueden disparar efectos de tu live.

## 2. Configuración en la compu del Logitech

Crea `~/.ohara/live-device.json` (en Windows: `C:\Users\TU_USUARIO\.ohara\live-device.json`):

```json
{ "baseUrl": "https://www.oharatcg.com", "key": "LA_LLAVE_DEL_PASO_1" }
```

## 3. Instalar el plugin

Requisito: **Logi Options+** instalado (Windows o Mac).

1. Descarga [`Ohara.lplug4`](./Ohara.lplug4) (en GitHub: botón *Download raw file*).
2. **Doble clic** al archivo → Logi Options+ pregunta si quieres instalar el plugin "Ohara" → *Instalar*.
3. Abre Logi Options+ → MX Creative Keypad → en la lista de acciones aparece **Ohara**.
   Si no aparece: ajustes de Logi Options+ → *Restart Logi Plugin Service*.

### Configurar qué hace cada botón

En Logi Options+ arrastra una acción de **Ohara** a cada botón y elige el parámetro
(p. ej. *Contador +1* → "Contador 1", *Efecto Ohara* → "Confeti"). Usa las páginas del
Keypad si necesitas más de 9 botones.

### Recompilar el plugin (solo si cambias el código)

El proyecto está en [`OharaPlugin/`](./OharaPlugin). Requiere **.NET SDK 10**.

```bash
dotnet tool install --global LogiPluginTool
cd integrations/logitech/OharaPlugin
dotnet build -c Release          # si Logi Options+ está en esta compu, se registra solo
logiplugintool pack ./bin/Release/ ../Ohara.lplug4
logiplugintool verify ../Ohara.lplug4
```

Notas del proyecto:
- `src/package/metadata/LoupedeckPackage.yaml`: `supportedDevices` incluye
  `LogitechCreativeFamily` (MX Creative Console) y `pluginFolderWin`/`pluginFolderMac`.
- En `OharaPlugin.csproj` el paso que registra el plugin en macOS tiene
  `ContinueOnError` para poder compilar en una Mac sin Logi Options+.

## 4. Acciones disponibles en Logi Options+

Cada acción es un botón independiente (sin submenú: Logi Options+ no siempre guarda el
parámetro elegido, así que no usamos parámetros).

| Grupo | Acciones | El botón muestra |
|---|---|---|
| Ohara · Contadores | `Contador 1 +1`, `Contador 1 −1` … hasta `Contador 8` | nombre (sin emoji), valor en vivo y + verde / − rojo |
| Ohara · Efectos | 🎊 Confeti, 💰 Vendido, 🔥 Hype, 🏆 GG, 🃏 Pull, 👁 Contadores on/off, 🔄 Contadores a 0, ❌ Quitar carta, 🧹 Limpiar escenas | ícono dibujado + nombre sobre su color (on/off en vivo) |
| Ohara · Sonidos | `Zelda` (+ 3 ráfagas de confeti), `Risser`, `Faaa`, `Corneta` — clips de la biblioteca del Live Desk, buscados por nombre | ícono + nombre |
| Ohara · Perillas | `Contador 1 (perilla)` … `Contador 8` (solo con Dialpad) | valor |
| Ohara · Fila | los 9 botones de la fila de órdenes (abajo) | quién va, cuántos sobres, quién sigue |
| Ohara · Break | `Break · Rojo +1` … `Break · Amarillo +1`, `Break · Deshacer`, `Break · On/off` (abajo) | sobres de ese color, de quién es, `· 1°` si va ganando, racha |
| Ohara · Duelo | `Duelo · +1/+2/+5`, `Duelo · Deshacer`, `Duelo · Pasar turno`, `Duelo · On/off`, `Duelo · Iniciar`, `Duelo · Finalizar`, `Duelo · Siguiente` (abajo) | color y marcador de quien tiene el turno, si ya están listos, quién va ganando |

La posición es el orden de los contadores en el Live Desk (1 = el primero).

### Página "Fila" (9 botones)

La fila de órdenes del stream: VIP primero (lista en `lib/live-stream/vips.ts`); entre VIPs y
entre los demás, el que compró primero. Se despacha **por orden completa**. Arma una
página del Keypad con estos botones, en este orden:

| | | |
|---|---|---|
| **1 · Despachar**: muestra a quién le toca (`@juan`, y de info `3 sobres`); al presionar despacha la orden **completa** y el overlay dice "¡Tu turno!" al siguiente | **2 · Fila completa**: muestra en el stream TODA la fila en páginas (16 por página, cambian solas) para que la gente vea cuándo le toca; se oculta sola, o presiona otra vez para quitarla | **3 · Deshacer**: la última orden despachada vuelve a la fila |
| **4 · Siguiente**: muestra quién sigue; al presionar, "Prepárate @maria" en el stream | **5 · Hit**: "¡Hit!" + confeti con el nombre de la orden que estás abriendo | **6 · Turno**: vuelve a mostrar "¡Tu turno! @juan" |
| **7 · Fila on/off**: muestra/oculta la fila en el stream | **8 · Mini/lista**: franja de una línea → lista con nombres → solo avatares | **9 · En fila**: cuántos hay y cuántos VIP (al presionar refresca) |

Se despacha por orden completa: aunque el producto diga "(3 Sobres)", la orden es un solo turno.

Extra: **Fila · Lado** voltea dónde va la fila en el stream (columna izquierda ↔ derecha, o franja mini arriba ↔ abajo). Ponla en otra página o en lugar de la que menos uses; también está en el panel.

Doble clic sin querer: el botón 1 manda la orden que mostraba; si ya cambió, el servidor no
despacha otra (409) y la tecla se redibuja.
Si ves `Ohara ⚠️` en los botones, revisa la llave o la conexión.

### Página "Break" (break de colores)

Seis jugadores, uno por color (compraron "Break Rojo", "Break Verde"… en Palmstreet).
Al abrir cada sobre, el color de la primera carta dice de quién es:

| | | |
|---|---|---|
| 1 Rojo +1 | 2 Verde +1 | 3 Azul +1 |
| 4 Morado +1 | 5 Negro +1 | 6 Amarillo +1 |
| 7 Deshacer (quita el último sobre) | 8 Break on/off | |

Requiere el plugin **v1.5** o más nuevo. API: `break_add { color }`, `break_undo`, `break_toggle`.

### Problemas comunes

- **Triángulo amarillo / desaparecen los botones al cambiar de app**: Logi Options+ crea
  perfiles por app (Chrome, VS Code…) y cambia los botones según la app activa. Borra esos
  perfiles en el selector de apps del Keypad, o agrega los botones de Ohara también ahí.
- **Rectángulos en vez de emojis**: la pantalla del Keypad no tiene fuente de emojis. El plugin
  dibuja sus propios íconos (SVG en `KeyArt.cs`) y quita los emojis de los nombres de contadores.
  Para ver las teclas como PNG crea la carpeta `~/.ohara/debug-keys/` (bórrala al terminar).
- **Tras actualizar no aparecen los botones** (visto con Logi Plugin Service 6.5): Logi deja apagado un plugin
  cuyo contenido cambió (`enabled 'False'` en `Disabled.log`, junto a `Ohara.log`) hasta que lo apruebas en Logi
  Options+. Pasa también al recompilar con `dotnet build`. El aviso `Plugin package verification failed` sale
  siempre y no es la causa. `logiplugintool install` 6.4.2 no funciona con ese servicio: instala con doble clic.
- **Diagnóstico**: el log del plugin está en
  `~/Library/Application Support/Logi/LogiPluginService/Logs/plugin_logs/Ohara.log`
  (Windows: `%LOCALAPPDATA%\Logi\LogiPluginService\Logs\plugin_logs\Ohara.log`). Cada toque
  escribe `Ohara: botón …` y `Ohara: POST … -> 200`.

## API (para AutoHotkey, curl, Stream Deck…)

`Authorization: Bearer <LIVE_DEVICE_KEY>` en todas las llamadas.

```bash
# Estado (contadores, carta en vivo, escenas, combos)
curl -H "Authorization: Bearer $KEY" https://www.oharatcg.com/api/live/device

# Acciones
curl -X POST https://www.oharatcg.com/api/live/device \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"action":"increment_counter","counter":"AA"}'
```

| `action` | Parámetros |
|---|---|
| `increment_counter` / `decrement_counter` | `counter` (nombre, ícono o posición), `amount` (default 1) |
| `set_counter` | `counter`, `value` |
| `reset_counters`, `toggle_counters` | — |
| `set_counters_enabled` | `enabled` (true/false) |
| `confetti` | `bursts` (opcional, 1–20 ráfagas a la vez) |
| `play_clip` | `clip` (nombre, id o posición del clip del desk), `confetti` (opcional, N ráfagas). Responde `clip.triggeredAt` y `clip.durationMs` |
| `end_clip` | `triggeredAt` (quita la escena del clip solo si sigue siendo ese disparo) |
| `trigger_combo` | `combo`: `sold`, `hype`, `gg`, `pull` |
| `trigger_stamp` | `text`, `subtitle` |
| `trigger_scene` | `type`, `props` |
| `set_banner` | `text`, `subtitle`, `visible` |
| `hide_scene` | `id` |
| `clear_scenes`, `clear_card` | — |
| `adjust_goal` | `amount` |

Crear/borrar contadores, torneo y batalla **no** están permitidos desde aquí.

### AutoHotkey v2 (Windows, alternativa rápida sin plugin)

Asigna en Logi Options+ un atajo (p. ej. `Ctrl+Alt+F1`) a cada botón y usa:

```autohotkey
#Requires AutoHotkey v2.0
KEY := EnvGet("OHARA_LIVE_KEY")  ; pon la llave en esta variable de entorno de Windows

Ohara(body) {
    req := ComObject("WinHttp.WinHttpRequest.5.1")
    req.Open("POST", "https://www.oharatcg.com/api/live/device", false)
    req.SetRequestHeader("Authorization", "Bearer " KEY)
    req.SetRequestHeader("Content-Type", "application/json")
    req.Send(body)
}

^!F1:: Ohara('{"action":"increment_counter","counter":1}')
^!F2:: Ohara('{"action":"increment_counter","counter":2}')
^!F3:: Ohara('{"action":"confetti"}')
^!F4:: Ohara('{"action":"trigger_combo","combo":"sold"}')
^!F5:: Ohara('{"action":"toggle_counters"}')
^!F9:: Ohara('{"action":"clear_scenes"}')
```

### Página "Duelo" (duelo 1vs1)

Pelean los dos primeros de la fila (Rojo vs Azul). Cada uno escribe en el chat **solo un número**;
abres su sobre y sumas el poder de cada carta **en miles** (5000 = 5) a quien tiene el turno.
Gana el más cercano a su número.

| | | |
|---|---|---|
| 1 +1 | 2 +2 | 3 +5 (suman a quien tiene el turno; la tecla se pinta de su color) |
| 4 Deshacer | 5 Pasar turno (terminó su sobre) | 6 Duelo on/off (al prender carga a los 2 primeros) |
| 7 Iniciar (solo con los dos números) | 8 Finalizar (ganador + despacha las 2 órdenes) | 9 Siguiente duelo |
