# ¡HIT! en pantalla con el pedal — qué hacer para que funcione

Abres un sobre, le haces zoom a la carta buena, pisas el pedal y en el stream sale la carta en grande
con «¡HIT!», su nombre, código y «Vale ≈ $X MXN» (9 segundos, con confeti y sonido).

---

## Una sola vez (preparación)

### 1. OBS: cámara virtual con la imagen del teléfono
1. En OBS, junto al botón **«Iniciar cámara virtual»**, toca el engrane ⚙.
2. **Tipo de salida:** `Fuente` → elige la fuente de la **cámara del teléfono**.
   (Así el escáner ve la carta limpia, sin el overlay encima.)
3. Acepta.

### 2. Pedal (Stream Deck)
1. Abre la app **Stream Deck** y selecciona el **Pedal**.
2. Arrastra la acción **Sistema → «Abrir»** al botón que quieras.
3. En «App / Archivo» elige: `~/Ohara-pedal/EscanearHit.app`
   (está en tu carpeta de usuario → `Ohara-pedal`; ya está creada).

### 3. Sets que estás abriendo
En el escáner, sección **«Sets que abres»**: ahora vienen **OP18** y **EB05**.
Cuando cambies de sets, quita/agrega (escribe el código y Enter). Se recuerda en ese navegador.

---

## Otra laptop (Mac)

1. Manda a la otra Mac (AirDrop) el archivo **`instalar-pedal.command`** (está en `~/Ohara-pedal/` y en
   `integrations/pedal/` del repo). No trae la llave.
2. En la otra Mac: **clic derecho → Abrir** (la primera vez macOS pregunta porque viene de otra compu).
3. Pega la llave del pedal (**LIVE_DEVICE_KEY** de Vercel → Settings → Environment Variables) y Enter.
   El instalador la comprueba con oharatcg.com sin disparar nada y crea `~/Ohara-pedal` con todas las mini-apps.
4. En la app Stream Deck de esa Mac: **Sistema → Abrir** → `~/Ohara-pedal/EscanearHit.app`.

No copies la carpeta `Ohara-pedal` tal cual: las mini-apps llevan la ruta de tu usuario y en otra Mac fallan.
**EscanearHit** = lee la carta y la pone en el stream. **Hit** = solo el aviso «Hit» de la fila (sonido).

---

## Cada live

1. **OBS → «Iniciar cámara virtual».**
2. Abre **https://www.oharatcg.com/studio/en-vivo/escaner** (con tu cuenta de admin).
3. Arriba a la izquierda elige la cámara **«OBS Virtual Camera»** (permite la cámara si lo pide).
4. **Haz clic en el video donde pones la carta** cuando haces zoom: ahí queda el recuadro de lectura.
   Ajusta el tamaño con «Zona: tamaño» si hace falta.
5. Revisa que arriba diga **«Pedal listo»** (punto verde).
6. **«Leer antes» va PRENDIDO** y **«Mandar al overlay» APAGADO** (así arranca): lee la carta en cuanto queda quieta
   pero NO la manda; al pisar el pedal sale al instante. En la tarjeta **«Pedal»**: **«Mostrar carta»** y 3 s (por defecto).
7. **Deja esa pestaña abierta todo el live** (no la cierres ni apagues la cámara): es la que ve la carta.

### Durante el live
- Pon la carta quieta en el recuadro → **pisa el pedal** → sale en el stream como «mostrar carta», con su precio,
  los segundos elegidos, y luego se quita sola. Sale al instante si ya la había leído (deja la carta quieta ~1 s
  antes de pisar); si pisas antes, tarda ~3–5 s.
- Con «¡HIT! (rayos)» en la tarjeta Pedal sale la escena grande de ¡HIT! en vez de la carta normal.
- Sin pedal: botón **«Mostrar N s»** (o «¡HIT! al stream») o tecla **H** en la pestaña del escáner.
- Si salió la versión equivocada (normal vs. alterna): en la etiqueta del escáner toca la versión
  correcta en «¿Otra versión?» y vuelve a pisar el pedal o presiona H.

---

## Si algo no funciona

| Pasa esto | Revisa |
|---|---|
| Pisas el pedal y no pasa nada | ¿La pestaña del escáner está abierta y dice «Pedal listo»? ¿El botón del pedal abre `EscanearHit.app`? |
| Aviso «la cámara no está prendida» | La cámara virtual de OBS está apagada, o no elegiste «OBS Virtual Camera». |
| Aviso «no vi ninguna carta» | La carta no quedó dentro del recuadro: haz clic en el video donde la pones. |
| Sale otra carta | ¿Está en «Sets que abres» el set correcto? Acerca/enfoca más la carta. |
| El video del escáner se ve negro | Inicia la cámara virtual en OBS y recarga la pestaña. |
| Sale el overlay encima de la carta en el escáner | En el ⚙ de la cámara virtual pon «Tipo de salida: Fuente» (paso 1). |

Notas: el ¡HIT! no sale mientras se revela un Mystery pack. Cuesta ~US$0.0006 por carta leída.
