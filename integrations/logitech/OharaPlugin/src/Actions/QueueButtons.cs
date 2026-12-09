namespace Loupedeck.OharaPlugin
{
    using System;
    using System.Globalization;
    using System.Text.Json;
    using System.Threading.Tasks;

    // Página "Ohara · Fila": la fila de órdenes del stream (quién sigue para
    // abrir su sobre). VIP primero; entre VIPs y entre los demás, el que compró
    // primero. Arma una página de 9 teclas con estos botones:
    //
    //   1 Abrí sobre (@juan 1/3) · 2 Terminar orden · 3 Deshacer
    //   4 Siguiente (@maria)     · 5 Hit            · 6 Turno
    //   7 Fila on/off            · 8 Vista mini/lista/avatares · 9 En fila (7 · VIP 2)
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
    }

    // 1 · Abrí un sobre de la orden actual. La tecla muestra a quién y cuál sobre.
    public class QueueOpenPackButton : QueueButton
    {
        public QueueOpenPackButton()
            : base("Fila · Abrí sobre", "Cuenta un sobre abierto de la orden actual; al terminar sus sobres sale de la fila")
        {
        }

        protected override Object Payload()
        {
            // Manda lo que la tecla mostraba: si la fila ya cambió (doble clic), el
            // servidor responde 409 y no cuenta otro sobre.
            if (OharaClient.QueueItem("current") is not JsonElement current)
            {
                return null;
            }
            return new { action = "queue_open_pack", orderId = Int(current, "orderId"), opened = Int(current, "opened") };
        }

        protected override BitmapImage Draw(PluginImageSize size)
        {
            if (OharaClient.QueueItem("current") is not JsonElement current)
            {
                return KeyArt.Queue(size, "ABRIR", "Fila", "vacía", Off);
            }
            var quantity = Math.Max(1, Int(current, "quantity"));
            var pack = Math.Min(Int(current, "opened") + 1, quantity);
            var detail = quantity > 1 ? $"Sobre {pack}/{quantity}" : "1 sobre";
            return KeyArt.Queue(size, Vip(current) ? "ABRIR · VIP" : "ABRIR", Handle(current), detail, Vip(current) ? Gold : Green);
        }
    }

    // 2 · Abre todos los sobres que le faltan a la orden actual.
    public class QueueFinishOrderButton : QueueButton
    {
        public QueueFinishOrderButton()
            : base("Fila · Terminar orden", "Marca todos los sobres de la orden actual y pasa al siguiente")
        {
        }

        protected override Object Payload() =>
            OharaClient.QueueItem("current") is JsonElement current
                ? new { action = "queue_finish_order", orderId = Int(current, "orderId") }
                : null;

        protected override BitmapImage Draw(PluginImageSize size)
        {
            if (OharaClient.QueueItem("current") is not JsonElement current)
            {
                return KeyArt.Effect(size, KeyArt.IconDoubleCheck, Off, "Terminar");
            }
            var left = Math.Max(1, Int(current, "quantity")) - Int(current, "opened");
            return KeyArt.Effect(size, KeyArt.IconDoubleCheck, Slate, left > 1 ? $"Terminar\nfaltan {left}" : "Terminar");
        }
    }

    // 3 · Deshace el último paso (un sobre, o una orden terminada de golpe).
    public class QueueUndoButton : QueueButton
    {
        public QueueUndoButton()
            : base("Fila · Deshacer", "Regresa el último sobre (o la última orden terminada)")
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

    // 5 · ¡Hit! con el nombre de quien era el último sobre abierto + confeti.
    public class QueueHitButton : QueueButton
    {
        public QueueHitButton()
            : base("Fila · Hit", "Celebra un hit con el nombre del comprador del último sobre abierto")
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
