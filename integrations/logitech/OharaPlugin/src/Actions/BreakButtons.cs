namespace Loupedeck.OharaPlugin
{
    using System;
    using System.Globalization;
    using System.Text.Json;
    using System.Threading.Tasks;

    // Página "Ohara · Break": el break de colores (6 jugadores, uno por color).
    // Al abrir cada sobre, el color de la primera carta dice de quién es: presiona
    // la tecla de ese color (+1). Si te equivocas, "Deshacer" quita el último.
    //
    //   1 Rojo +1    · 2 Verde +1  · 3 Azul +1
    //   4 Morado +1  · 5 Negro +1  · 6 Amarillo +1
    //   7 Deshacer   · 8 Break on/off (opcional)
    //
    // Cada tecla muestra cuántos lleva ese color, de quién es y si va ganando.
    // Ver lib/live-stream/colorBreak.ts y POST /api/live/device (break_*).
    public abstract class BreakButton : PluginDynamicCommand
    {
        protected static readonly BitmapColor Slate = new BitmapColor(71, 85, 105);
        protected static readonly BitmapColor Off = new BitmapColor(63, 63, 70);

        private readonly String _label;

        protected BreakButton(String label, String description)
            : base(label, description, "Ohara · Break")
        {
            this._label = label;
            OharaClient.StateChanged += () => this.ActionImageChanged();
        }

        protected override void RunCommand(String actionParameter)
        {
            PluginLog.Info($"Ohara: botón break {this._label}");
            Task.Run(() => OharaClient.SendAsync(this.Payload()));
        }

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
    }

    // +1 a un color. Una clase por color: Logi Options+ no siempre guarda
    // parámetros, así que cada tecla es su propia acción.
    public abstract class BreakColorButton : BreakButton
    {
        private readonly String _color;
        private readonly String _name;
        private readonly BitmapColor _background;

        protected BreakColorButton(String color, String name, BitmapColor background)
            : base($"Break · {name} +1", $"Suma un sobre al jugador {name} del break de colores")
        {
            this._color = color;
            this._name = name;
            this._background = background;
        }

        protected override Object Payload() => new { action = "break_add", color = this._color };

        protected override BitmapImage Draw(PluginImageSize size)
        {
            var top = this._name.ToUpperInvariant();
            if (OharaClient.BreakSeat(this._color) is not JsonElement seat)
            {
                return KeyArt.Queue(size, top, "+1", "", this._background);
            }
            var count = seat.TryGetProperty("count", out var c) && c.TryGetInt32(out var n) ? n : 0;
            var leader = seat.TryGetProperty("leader", out var l) && l.ValueKind == JsonValueKind.True;
            var streak = seat.TryGetProperty("streak", out var s) && s.TryGetInt32(out var k) ? k : 0;
            var user = seat.TryGetProperty("username", out var u) && u.ValueKind == JsonValueKind.String ? u.GetString() : null;
            var bottom = streak >= 3
                ? $"RACHA x{streak}"
                : user != null ? "@" + KeyArt.Short(user.TrimStart('@')) : "libre";
            return KeyArt.Queue(size, leader ? $"{top} · 1°" : top, count.ToString(CultureInfo.InvariantCulture), bottom, this._background);
        }
    }

    public class BreakRedButton : BreakColorButton
    {
        public BreakRedButton() : base("rojo", "Rojo", new BitmapColor(220, 38, 38)) { }
    }

    public class BreakGreenButton : BreakColorButton
    {
        public BreakGreenButton() : base("verde", "Verde", new BitmapColor(22, 163, 74)) { }
    }

    public class BreakBlueButton : BreakColorButton
    {
        public BreakBlueButton() : base("azul", "Azul", new BitmapColor(37, 99, 235)) { }
    }

    public class BreakPurpleButton : BreakColorButton
    {
        public BreakPurpleButton() : base("morado", "Morado", new BitmapColor(109, 40, 217)) { }
    }

    public class BreakBlackButton : BreakColorButton
    {
        public BreakBlackButton() : base("negro", "Negro", new BitmapColor(24, 24, 27)) { }
    }

    public class BreakYellowButton : BreakColorButton
    {
        // Amarillo oscuro: el texto de la tecla es blanco.
        public BreakYellowButton() : base("amarillo", "Amarillo", new BitmapColor(202, 138, 4)) { }
    }

    // Deshace el último sobre (te equivocaste de color).
    public class BreakUndoButton : BreakButton
    {
        public BreakUndoButton()
            : base("Break · Deshacer", "Quita el último sobre que sumaste en el break de colores")
        {
        }

        protected override Object Payload() => new { action = "break_undo" };

        protected override BitmapImage Draw(PluginImageSize size)
        {
            var opened = OharaClient.Break is JsonElement b && b.TryGetProperty("opened", out var o) && o.TryGetInt32(out var n) ? n : 0;
            return KeyArt.Effect(size, KeyArt.IconReset, opened > 0 ? Slate : Off, "Deshacer");
        }
    }

    // Prende / apaga el juego en el stream (con el juego prendido el overlay solo muestra el juego).
    public class BreakToggleButton : BreakButton
    {
        public BreakToggleButton()
            : base("Break · On/off", "Muestra u oculta el break de colores en el stream")
        {
        }

        protected override Object Payload() => new { action = "break_toggle" };

        protected override BitmapImage Draw(PluginImageSize size)
        {
            var on = OharaClient.Break is JsonElement b && b.TryGetProperty("active", out var a) && a.ValueKind == JsonValueKind.True;
            return KeyArt.Effect(size, on ? KeyArt.IconEye : KeyArt.IconEyeOff, on ? new BitmapColor(109, 40, 217) : Off, on ? "Break\nON" : "Break\nOFF");
        }
    }
}
