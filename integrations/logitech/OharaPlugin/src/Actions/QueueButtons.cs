namespace Loupedeck.OharaPlugin
{
    using System;
    using System.Globalization;
    using System.Text.Json;
    using System.Text.RegularExpressions;
    using System.Threading.Tasks;

    // Página "Ohara · Fila": la fila de órdenes del stream (a quién le toca).
    // Se despacha POR ORDEN COMPLETA (aunque el producto traiga varios sobres).
    // VIP primero; entre VIPs y entre los demás, el que compró primero.
    // Arma una página de 9 teclas con estos botones:
    //
    //   1 Despachar (@juan)  · 2 Fila completa (en el stream) · 3 Deshacer
    //   4 Siguiente (@maria) · 5 Hit                          · 6 Turno
    //   7 Fila on/off        · 8 Vista mini/lista/avatares    · 9 En fila (7 · VIP 2)
    //
    //   Extra (otra página o en lugar de alguno): "Fila · Lado" voltea la columna
    //   izquierda ↔ derecha o la franja mini arriba ↔ abajo.
    //
    // Ver lib/live-stream/orderQueue.ts y POST /api/live/device (queue_*).
    public abstract class QueueButton : PluginDynamicCommand
    {
        protected static readonly BitmapColor Green = new BitmapColor(22, 163, 74);
        protected static readonly BitmapColor Gold = new BitmapColor(202, 138, 4);
        protected static readonly BitmapColor Blue = new BitmapColor(37, 99, 235);
        protected static readonly BitmapColor Red = new BitmapColor(220, 38, 38);
        protected static readonly BitmapColor Slate = new BitmapColor(71, 85, 105);
        protected static readonly BitmapColor Off = new BitmapColor(63, 63, 70);

        private readonly String _label;

        protected QueueButton(String label, String description)
            : base(label, description, "Ohara · Fila")
        {
            this._label = label;
            OharaClient.StateChanged += () => this.ActionImageChanged();
        }

        protected override void RunCommand(String actionParameter)
        {
            PluginLog.Info($"Ohara: botón fila {this._label}");
            var payload = this.Payload();
            if (payload == null)
            {
                Task.Run(OharaClient.RefreshAsync);
                return;
            }
            Task.Run(() => OharaClient.SendAsync(payload));
        }

        /// <summary>Lo que se manda al presionar (null = solo refrescar).</summary>
        protected abstract Object Payload();

        protected override String GetCommandDisplayName(String actionParameter, PluginImageSize imageSize) => this._label;

        protected override BitmapImage GetCommandImage(String actionParameter, PluginImageSize imageSize)
        {
            try
            {
                return OharaClient.LastError != null ? KeyArt.Error(imageSize) : this.Draw(imageSize);
            }
            catch (Exception ex)
            {
                PluginLog.Error(ex, $"Ohara: no pude dibujar {this._label}");
                return null;
            }
        }

        protected abstract BitmapImage Draw(PluginImageSize size);

        // ── Lectura de la fila ──

        protected static String Str(JsonElement item, String name) =>
            item.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : "";

        protected static Int32 Int(JsonElement item, String name) =>
            item.TryGetProperty(name, out var v) && v.TryGetInt32(out var i) ? i : 0;

        protected static Boolean Vip(JsonElement item) =>
            item.TryGetProperty("vip", out var v) && v.ValueKind == JsonValueKind.True;

        protected static String Handle(JsonElement item) => "@" + KeyArt.Short(Str(item, "username").TrimStart('@'));

        protected static Int32 QueueInt(String name) =>
            OharaClient.Queue is JsonElement q ? Int(q, name) : 0;

        protected static String QueueView =>
            OharaClient.Queue is JsonElement q ? Str(q, "view") : "";

        protected static String QueueField(String name) =>
            OharaClient.Queue is JsonElement q ? Str(q, name) : "";
    }

    // 1 · Despacha la orden actual (completa) y pasa al siguiente. La tecla
    //     muestra a quién le toca. (Nombre de clase heredado de "Abrí sobre":
    //     se conserva para que la tecla ya asignada cambie sola.)
    public class QueueOpenPackButton : QueueButton
    {
        public QueueOpenPackButton()
            : base("Fila · Despachar", "Despacha la orden actual completa y pasa al siguiente de la fila")
        {
        }

        protected override Object Payload()
        {
            // Manda lo que la tecla mostraba: si la fila ya cambió (doble clic), el
            // servidor responde 409 y no despacha otra.
            if (OharaClient.QueueItem("current") is not JsonElement current)
            {
                return null;
            }
            return new { action = "queue_dispatch", orderId = Int(current, "orderId"), opened = Int(current, "opened") };
        }

        protected override BitmapImage Draw(PluginImageSize size)
        {
            if (OharaClient.QueueItem("current") is not JsonElement current)
            {
                return KeyArt.Queue(size, "DESPACHAR", "Fila", "vacía", Off);
            }
            return KeyArt.Queue(size, Vip(current) ? "DESPACHAR · VIP" : "DESPACHAR", Handle(current), Detail(current), Vip(current) ? Gold : Green);
        }

        private static readonly Regex Packs = new Regex(@"\((\d{1,2})\s*sobres?\)", RegexOptions.IgnoreCase);

        // "3 sobres" / "2× · 3 sobres": informativo (la orden se despacha completa).
        private static String Detail(JsonElement item)
        {
            var match = Packs.Match(Str(item, "productName"));
            var packs = match.Success ? $"{match.Groups[1].Value} sobres" : "";
            var quantity = Int(item, "quantity");
            return quantity > 1 ? (packs.Length > 0 ? $"{quantity}× · {packs}" : $"{quantity}×") : packs;
        }
    }

    // 2 · Fila completa: muestra en el stream TODA la fila en páginas para que la
    //     gente vea cuándo le toca (se oculta sola; al presionar otra vez, se quita).
    //     (Nombre de clase heredado de "Terminar orden": así la tecla 2 cambia sola.)
    public class QueueFinishOrderButton : QueueButton
    {
        public QueueFinishOrderButton()
            : base("Fila · Fila completa", "Muestra en el stream toda la fila en páginas; otra vez para quitarla")
        {
        }

        protected override Object Payload() => new { action = "queue_board", show = "toggle" };

        protected override BitmapImage Draw(PluginImageSize size)
        {
            var on = OharaClient.Queue is JsonElement q && q.TryGetProperty("board", out var b) && b.ValueKind == JsonValueKind.True;
            var total = QueueInt("total");
            return on
                ? KeyArt.Queue(size, "EN PANTALLA", "Quitar", "fila completa", new BitmapColor(202, 138, 4))
                : KeyArt.Queue(size, "FILA COMPLETA", total.ToString(CultureInfo.InvariantCulture), "mostrar", total > 0 ? new BitmapColor(37, 99, 235) : Off);
        }
    }

    // Extra · Dónde va la fila: voltea la columna izquierda ↔ derecha (lista /
    //     avatares) o la franja mini arriba ↔ abajo. La tecla muestra dónde está.
    public class QueueSideButton : QueueButton
    {
        public QueueSideButton()
            : base("Fila · Lado", "Cambia la columna de la fila de izquierda a derecha, o la franja mini de arriba a abajo")
        {
        }

        protected override Object Payload() => new { action = "queue_position", position = "flip" };

        protected override BitmapImage Draw(PluginImageSize size)
        {
            var view = QueueView;
            var teal = new BitmapColor(13, 148, 136);
            if (view == "mini")
            {
                return QueueField("strip") == "bottom"
                    ? KeyArt.Effect(size, KeyArt.IconStripBottom, teal, "Abajo")
                    : KeyArt.Effect(size, KeyArt.IconStripTop, teal, "Arriba");
            }
            var color = view == "off" || view == "" ? Off : teal;
            return QueueField("side") == "left"
                ? KeyArt.Effect(size, KeyArt.IconSideLeft, color, "Izquierda")
                : KeyArt.Effect(size, KeyArt.IconSideRight, color, "Derecha");
        }
    }

    // 3 · Deshace el último paso: la última orden despachada vuelve a la fila.
    public class QueueUndoButton : QueueButton
    {
        public QueueUndoButton()
            : base("Fila · Deshacer", "La última orden despachada vuelve a la fila")
        {
        }

        protected override Object Payload() => new { action = "queue_undo" };

        protected override BitmapImage Draw(PluginImageSize size) => KeyArt.Effect(size, KeyArt.IconReset, Slate, "Deshacer");
    }

    // 4 · Quién sigue; al presionar, aviso "Prepárate @maria" en el stream.
    public class QueueNextButton : QueueButton
    {
        public QueueNextButton()
            : base("Fila · Siguiente", "Muestra quién sigue; al presionar, aviso Prepárate en el stream")
        {
        }

        protected override Object Payload() =>
            OharaClient.QueueItem("next") is JsonElement ? new { action = "queue_announce", kind = "next" } : null;

        protected override BitmapImage Draw(PluginImageSize size)
        {
            if (OharaClient.QueueItem("next") is not JsonElement next)
            {
                return KeyArt.Queue(size, "SIGUE", "Nadie", "", Off);
            }
            return KeyArt.Queue(size, Vip(next) ? "SIGUE · VIP" : "SIGUE", Handle(next), "avisar", Vip(next) ? Gold : Blue);
        }
    }

    // 5 · ¡Hit! con el nombre de la orden que estás abriendo + confeti.
    public class QueueHitButton : QueueButton
    {
        public QueueHitButton()
            : base("Fila · Hit", "Celebra un hit con el nombre de la orden que estás abriendo")
        {
        }

        protected override Object Payload() => new { action = "queue_announce", kind = "hit" };

        protected override BitmapImage Draw(PluginImageSize size) => KeyArt.Effect(size, KeyArt.IconFlame, Red, "Hit");
    }

    // 6 · Vuelve a lanzar la tarjeta "¡Tu turno! @juan".
    public class QueueTurnButton : QueueButton
    {
        public QueueTurnButton()
            : base("Fila · Turno", "Muestra en grande a quién le toca")
        {
        }

        protected override Object Payload() =>
            OharaClient.QueueItem("current") is JsonElement ? new { action = "queue_announce", kind = "turn" } : null;

        protected override BitmapImage Draw(PluginImageSize size) =>
            KeyArt.Effect(size, KeyArt.IconMegaphone, OharaClient.QueueItem("current") is JsonElement ? Blue : Off, "Turno");
    }

    // 7 · Muestra u oculta la fila en el overlay.
    public class QueueToggleButton : QueueButton
    {
        public QueueToggleButton()
            : base("Fila · On/off", "Muestra u oculta la fila de órdenes en el stream")
        {
        }

        protected override Object Payload() => new { action = "queue_view", view = "toggle" };

        protected override BitmapImage Draw(PluginImageSize size)
        {
            var off = QueueView == "off";
            return KeyArt.Effect(size, off ? KeyArt.IconEyeOff : KeyArt.IconEye, off ? Off : new BitmapColor(13, 148, 136), off ? "Fila\nOFF" : "Fila\nON");
        }
    }

    // 8 · Cambia entre franja mini → lista con nombres → solo avatares (y la
    //     prende si estaba oculta).
    public class QueueViewButton : QueueButton
    {
        public QueueViewButton()
            : base("Fila · Mini/lista", "Cambia la fila del stream: franja mini → lista con nombres → solo avatares")
        {
        }

        protected override Object Payload() => new { action = "queue_view", view = "cycle" };

        protected override BitmapImage Draw(PluginImageSize size)
        {
            var view = QueueView;
            var violet = new BitmapColor(124, 58, 237);
            return view switch
            {
                "list" => KeyArt.Effect(size, KeyArt.IconListView, violet, "Lista"),
                "avatars" => KeyArt.Effect(size, KeyArt.IconAvatarsView, violet, "Avatares"),
                _ => KeyArt.Effect(size, KeyArt.IconStripView, view == "off" ? Off : violet, "Mini"),
            };
        }
    }

    // 9 · Cuántos hay en la fila (y cuántos VIP). Al presionar, refresca.
    public class QueueInfoButton : QueueButton
    {
        public QueueInfoButton()
            : base("Fila · En fila", "Cuántas órdenes hay en la fila y cuántas son VIP")
        {
        }

        protected override Object Payload() => null;

        protected override BitmapImage Draw(PluginImageSize size)
        {
            var total = QueueInt("total");
            var vips = QueueInt("vipCount");
            return KeyArt.Queue(
                size,
                "EN FILA",
                total.ToString(CultureInfo.InvariantCulture),
                vips > 0 ? $"VIP {vips}" : "",
                total > 0 ? new BitmapColor(30, 41, 59) : Off);
        }
    }
}
