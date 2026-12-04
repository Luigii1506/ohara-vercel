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

Requisitos: **Logi Options+**, **.NET SDK** (10 o más nuevo).

```bash
dotnet tool install --global LogiPluginTool
cd ~
logiplugintool generate Ohara          # crea ~/OharaPlugin
```

Copia los archivos de esta carpeta al proyecto generado:

| De aquí | A |
|---|---|
| `plugin/OharaClient.cs` | `~/OharaPlugin/src/OharaClient.cs` |
| `plugin/Actions/*.cs` | `~/OharaPlugin/src/Actions/` |

Borra los ejemplos que trae la plantilla en `src/Actions/` (CounterCommand,
CounterAdjustment…) para que no se dupliquen.

En `~/OharaPlugin/src/OharaPlugin.cs`:

```csharp
public override Boolean HasNoApplication => true;
public override Boolean UsesApplicationApiOnly => true;

public override void Load() => OharaClient.Start();
public override void Unload() => OharaClient.Stop();
```

Compila (al compilar se registra solo en Logi Options+):

```bash
cd ~/OharaPlugin
dotnet build
```

En Logi Options+ → MX Creative Keypad → **All Actions** → **Installed Plugins** → **Ohara**.
Si no aparece: ajustes de Logi Options+ → *Restart Logi Plugin Service*.

## 4. Acciones disponibles en Logi Options+

| Acción | Parámetro | Qué hace | El botón muestra |
|---|---|---|---|
| Contador +1 | Contador 1–8 | Suma 1 al contador de esa posición del desk | `AA +` / valor |
| Contador −1 | Contador 1–8 | Resta 1 | `AA −` / valor |
| Contador (perilla) | Contador 1–8 | Girar suma/resta | valor |
| Efecto Ohara | Confeti, Vendido, Hype, GG, Pull, Contadores on/off, Contadores a 0, Quitar carta, Limpiar escenas | Lo mismo que el botón del desk | nombre (on/off en vivo) |

La posición es el orden de los contadores en el Live Desk (1 = el primero).
Si ves `Ohara ⚠️` en los botones, revisa la llave o la conexión.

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
| `confetti` | — |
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
