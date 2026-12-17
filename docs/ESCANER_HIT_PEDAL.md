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

## Cada live

1. **OBS → «Iniciar cámara virtual».**
2. Abre **https://www.oharatcg.com/studio/en-vivo/escaner** (con tu cuenta de admin).
3. Arriba a la izquierda elige la cámara **«OBS Virtual Camera»** (permite la cámara si lo pide).
4. **Haz clic en el video donde pones la carta** cuando haces zoom: ahí queda el recuadro de lectura.
   Ajusta el tamaño con «Zona: tamaño» si hace falta.
5. Revisa que arriba diga **«Pedal listo»** (punto verde).
6. **«Automático» va APAGADO** (así arranca): la IA solo lee la carta cuando pisas el pedal.
   En la tarjeta **«Pedal»** elige **«Mostrar carta»** (por defecto) y cuántos segundos: 5, 8 o 12.
7. **Deja esa pestaña abierta todo el live** (no la cierres ni apagues la cámara): es la que ve la carta.

### Durante el live
- Carta en el recuadro → **pisa el pedal** → lee la carta (~3–5 s) y sale en el stream como «mostrar carta»,
  con su precio, los segundos elegidos; luego se quita sola. Si la dejas y vuelves a pisar, sale al instante.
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
