namespace Loupedeck.OharaPlugin
{
    using System;
    using System.Globalization;
    using System.Text.Json;
    using System.Threading.Tasks;

    // Página "Ohara · Duelo": duelo 1vs1 entre los dos primeros de la fila.
    // Cada uno dice un número en el chat; abres su sobre y sumas el poder de
    // cada carta EN MILES (5000 = 5) a quien tiene el turno. Gana el más cercano.
    //
    //   1 +1            · 2 +2               · 3 +5
    //   4 Deshacer      · 5 Pasar turno      · 6 Duelo on/off
    //   7 Iniciar       · 8 Finalizar        · 9 Siguiente duelo
    //
    // Las teclas de puntos se pintan del color de quien tiene el turno (Rojo/Azul)
    // y muestran su marcador. Ver lib/live-stream/duel.ts y POST /api/live/device (duel_*).
    public abstract class DuelButton : PluginDynamicCommand
    {
        protected static readonly BitmapColor Red = new BitmapColor(220, 38, 38);
        protected static readonly BitmapColor Blue = new BitmapColor(37, 99, 235);
        protected static readonly BitmapColor Slate = new BitmapColor(71, 85, 105);
        protected static readonly BitmapColor Off = new BitmapColor(63, 63, 70);
        protected static readonly BitmapColor Amber = new BitmapColor(217, 119, 6);
        protected static readonly BitmapColor Violet = new BitmapColor(109, 40, 217);

        private readonly String _label;

        protected DuelButton(String label, String description)
            : base(label, description, "Ohara · Duelo")
        {
            this._label = label;
            OharaClient.StateChanged += () => this.ActionImageChanged();
        }

        protected override void RunCommand(String actionParameter)
        {
            PluginLog.Info($"Ohara: botón duelo {this._label}");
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

        protected static String Phase =>
            OharaClient.Duel is JsonElement d && d.TryGetProperty("phase", out var p) && p.ValueKind == JsonValueKind.String ? p.GetString() : "idle";

        protected static String Turn =>
            OharaClient.Duel is JsonElement d && d.TryGetProperty("turn", out var t) && t.ValueKind == JsonValueKind.String ? t.GetString() : null;

        protected static Boolean Flag(String name) =>
            OharaClient.Duel is JsonElement d && d.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.True;

        protected static String Name(JsonElement fighter) =>
            fighter.TryGetProperty("username", out var u) && u.ValueKind == JsonValueKind.String ? "@" + KeyArt.Short(u.GetString().TrimStart('@')) : "?";

        protected static Int32? Int(JsonElement fighter, String name) =>
            fighter.TryGetProperty(name, out var v) && v.TryGetInt32(out var n) ? n : null;

        protected static BitmapColor SideColor(String side) => side == "b" ? Blue : Red;
    }

    // +N al que tiene el turno. Una clase por valor (sin parámetros).
    public abstract class DuelPointsButton : DuelButton
    {
        private readonly Int32 _points;

        protected DuelPointsButton(Int32 points)
            : base($"Duelo · +{points}", $"Suma {points} (poder en miles) a quien tiene el turno en el duelo")
        {
            this._points = points;
        }

        protected override Object Payload() => new { action = "duel_add", points = this._points };

        protected override BitmapImage Draw(PluginImageSize size)
        {
            var main = $"+{this._points}";
            var turn = Turn;
            if (Phase != "fight" || turn == null || OharaClient.DuelFighter(turn) is not JsonElement f)
            {
                return KeyArt.Queue(size, "DUELO", main, Phase == "fight" ? "sobres listos" : "sin batalla", Off);
            }
            var score = Int(f, "score") ?? 0;
            var target = Int(f, "target");
            var top = $"{(turn == "b" ? "AZUL" : "ROJO")} · {score.ToString(CultureInfo.InvariantCulture)}/{(target?.ToString(CultureInfo.InvariantCulture) ?? "?")}";
            return KeyArt.Queue(size, top, main, Name(f), SideColor(turn));
        }
    }

    public class DuelPlus1Button : DuelPointsButton
    {
        public DuelPlus1Button() : base(1) { }
    }

    public class DuelPlus2Button : DuelPointsButton
    {
        public DuelPlus2Button() : base(2) { }
    }

    public class DuelPlus5Button : DuelPointsButton
    {
        public DuelPlus5Button() : base(5) { }
    }

    // Deshace lo último (puntos o pasar turno).
    public class DuelUndoButton : DuelButton
    {
        public DuelUndoButton() : base("Duelo · Deshacer", "Deshace lo último del duelo (puntos o cambio de turno)") { }

        protected override Object Payload() => new { action = "duel_undo" };

        protected override BitmapImage Draw(PluginImageSize size) =>
            KeyArt.Effect(size, KeyArt.IconReset, Phase == "fight" ? Slate : Off, "Deshacer");
    }

    // Terminó su sobre: el turno pasa al otro.
    public class DuelPassButton : DuelButton
    {
        public DuelPassButton() : base("Duelo · Pasar turno", "Terminó el sobre de quien tiene el turno: pasa al otro") { }

        protected override Object Payload() => new { action = "duel_pack" };

        protected override BitmapImage Draw(PluginImageSize size)
        {
            var turn = Turn;
            if (Phase != "fight" || turn == null)
            {
                return KeyArt.Effect(size, KeyArt.IconLookNext, Off, "Pasar\nturno");
            }
            var next = turn == "a" ? "b" : "a";
            var nextName = OharaClient.DuelFighter(next) is JsonElement f ? Name(f) : "";
            return KeyArt.Queue(size, "PASAR TURNO", next == "b" ? "→ AZUL" : "→ ROJO", nextName, SideColor(next));
        }
    }

    // Muestra / oculta el duelo (al prender carga a los dos primeros de la fila).
    public class DuelToggleButton : DuelButton
    {
        public DuelToggleButton() : base("Duelo · On/off", "Muestra u oculta el duelo 1vs1 en el stream") { }

        protected override Object Payload() => new { action = "duel_toggle" };

        protected override BitmapImage Draw(PluginImageSize size)
        {
            var on = Flag("active");
            return KeyArt.Effect(size, on ? KeyArt.IconEye : KeyArt.IconEyeOff, on ? Violet : Off, on ? "Duelo\nON" : "Duelo\nOFF");
        }
    }

    // ¡A pelear! Solo cuando los dos tienen número.
    public class DuelStartButton : DuelButton
    {
        public DuelStartButton() : base("Duelo · Iniciar", "Inicia la batalla (los dos ya dijeron su número)") { }

        protected override Object Payload() => new { action = "duel_start" };

        protected override BitmapImage Draw(PluginImageSize size)
        {
            var phase = Phase;
            if (phase == "fight")
            {
                return KeyArt.Queue(size, "BATALLA", "¡PELEA!", "en curso", Slate);
            }
            if (phase != "lobby")
            {
                return KeyArt.Queue(size, "INICIAR", "—", "carga un duelo", Off);
            }
            if (Flag("ready"))
            {
                return KeyArt.Queue(size, "INICIAR", "¡VS!", "listos", new BitmapColor(190, 18, 60));
            }
            var a = OharaClient.DuelFighter("a");
            var b = OharaClient.DuelFighter("b");
            var waiting = a == null || b == null ? "falta rival" : "esperan número";
            var count = (a is JsonElement fa && Int(fa, "target") != null ? 1 : 0) + (b is JsonElement fb && Int(fb, "target") != null ? 1 : 0);
            return KeyArt.Queue(size, "INICIAR", $"{count}/2", waiting, Off);
        }
    }

    // Ganador + despacha las órdenes de los dos.
    public class DuelFinishButton : DuelButton
    {
        public DuelFinishButton() : base("Duelo · Finalizar", "Termina la batalla: anuncia al ganador y despacha las órdenes de los dos") { }

        protected override Object Payload() => new { action = "duel_finish" };

        protected override BitmapImage Draw(PluginImageSize size)
        {
            if (Phase == "result")
            {
                var winner = OharaClient.Duel is JsonElement d && d.TryGetProperty("winner", out var w) && w.ValueKind == JsonValueKind.String ? w.GetString() : null;
                if (winner != null && OharaClient.DuelFighter(winner) is JsonElement f)
                {
                    return KeyArt.Queue(size, "GANÓ", winner == "b" ? "AZUL" : "ROJO", Name(f), SideColor(winner));
                }
                return KeyArt.Queue(size, "FINAL", "EMPATE", "", Amber);
            }
            if (Phase != "fight")
            {
                return KeyArt.Effect(size, KeyArt.IconTrophy, Off, "Finalizar");
            }
            var leader = OharaClient.Duel is JsonElement dd && dd.TryGetProperty("leader", out var l) && l.ValueKind == JsonValueKind.String ? l.GetString() : null;
            var bottom = leader != null && OharaClient.DuelFighter(leader) is JsonElement lf ? "va " + Name(lf) : "parejos";
            return KeyArt.Queue(size, "FINALIZAR", "¡FIN!", bottom, Amber);
        }
    }

    // Carga a los dos siguientes de la fila.
    public class DuelNextButton : DuelButton
    {
        public DuelNextButton() : base("Duelo · Siguiente", "Carga el siguiente duelo con los dos siguientes de la fila") { }

        protected override Object Payload() => new { action = "duel_next" };

        protected override BitmapImage Draw(PluginImageSize size)
        {
            var number = OharaClient.Duel is JsonElement d && d.TryGetProperty("number", out var n) && n.TryGetInt32(out var k) ? k : 0;
            var ready = Phase == "result" || Phase == "idle";
            return KeyArt.Queue(size, "SIGUIENTE", $"#{(number + 1).ToString(CultureInfo.InvariantCulture)}", Phase == "fight" ? "termina antes" : "duelo", ready ? Slate : Off);
        }
    }
}
