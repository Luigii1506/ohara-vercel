namespace Loupedeck.OharaPlugin
{
    using System;
    using System.Threading.Tasks;

    // Un botón por contador y dirección ("Contador 1 +1", "Contador 1 −1"...).
    // Sin parámetros: Logi Options+ no siempre guarda el parámetro elegido.
    // La posición es el orden de los contadores en el Live Desk (1 = el primero).
    public abstract class CounterButton : PluginDynamicCommand
    {
        private readonly Int32 _position;
        private readonly Int32 _delta;

        protected CounterButton(Int32 position, Int32 delta)
            : base($"Contador {position} {(delta > 0 ? "+1" : "−1")}", $"{(delta > 0 ? "Suma" : "Resta")} 1 al contador {position} del Live Desk", "Ohara · Contadores")
        {
            this._position = position;
            this._delta = delta;
            OharaClient.StateChanged += () => this.ActionImageChanged();
        }

        protected override void RunCommand(String actionParameter)
        {
            PluginLog.Info($"Ohara: botón contador {this._position} {this._delta:+0;-0}");
            var action = this._delta > 0 ? "increment_counter" : "decrement_counter";
            Task.Run(() => OharaClient.SendAsync(new { action, counter = this._position, amount = 1 }));
        }

        protected override String GetCommandDisplayName(String actionParameter, PluginImageSize imageSize)
        {
            var (label, value) = this.Read();
            return $"{label} {(this._delta > 0 ? "+" : "-")}\n{value?.ToString() ?? "-"}";
        }

        protected override BitmapImage GetCommandImage(String actionParameter, PluginImageSize imageSize)
        {
            try
            {
                if (OharaClient.LastError != null)
                {
                    return KeyArt.Error(imageSize);
                }
                var (label, value) = this.Read();
                return KeyArt.Counter(imageSize, label, value, this._delta);
            }
            catch (Exception ex)
            {
                PluginLog.Error(ex, $"Ohara: no pude dibujar el contador {this._position}");
                return null;
            }
        }

        private (String Label, Int32? Value) Read()
        {
            var fallback = $"Contador {this._position}";
            if (OharaClient.GetCounter(this._position) is not { } counter)
            {
                return (fallback, null);
            }
            var label = counter.TryGetProperty("label", out var l) ? KeyArt.StripEmoji(l.GetString()) : "";
            if (label.Length == 0)
            {
                label = counter.TryGetProperty("name", out var n) ? KeyArt.StripEmoji(n.GetString()) : "";
            }
            var value = counter.TryGetProperty("value", out var v) && v.TryGetInt32(out var i) ? i : (Int32?)null;
            return (label.Length > 0 ? label : fallback, value);
        }
    }

    // Perilla (Dialpad): girar suma/resta al contador.
    public abstract class CounterDial : PluginDynamicAdjustment
    {
        private readonly Int32 _position;

        protected CounterDial(Int32 position)
            : base($"Contador {position} (perilla)", $"Gira para sumar o restar al contador {position}", "Ohara · Perillas", hasReset: false)
        {
            this._position = position;
            OharaClient.StateChanged += () => this.AdjustmentValueChanged();
        }

        protected override void ApplyAdjustment(String actionParameter, Int32 diff)
        {
            if (diff == 0)
            {
                return;
            }
            var action = diff > 0 ? "increment_counter" : "decrement_counter";
            Task.Run(() => OharaClient.SendAsync(new { action, counter = this._position, amount = Math.Abs(diff) }));
        }

        protected override String GetAdjustmentValue(String actionParameter)
        {
            try
            {
                return OharaClient.GetCounter(this._position) is { } counter
                    ? counter.GetProperty("value").GetInt32().ToString()
                    : "—";
            }
            catch (Exception ex)
            {
                PluginLog.Error(ex, $"Ohara: no pude leer el contador {this._position}");
                return "—";
            }
        }
    }

    public class Counter1Up : CounterButton
    {
        public Counter1Up()
            : base(1, +1)
        {
        }
    }

    public class Counter1Down : CounterButton
    {
        public Counter1Down()
            : base(1, -1)
        {
        }
    }

    public class Counter1Dial : CounterDial
    {
        public Counter1Dial()
            : base(1)
        {
        }
    }

    public class Counter2Up : CounterButton
    {
        public Counter2Up()
            : base(2, +1)
        {
        }
    }

    public class Counter2Down : CounterButton
    {
        public Counter2Down()
            : base(2, -1)
        {
        }
    }

    public class Counter2Dial : CounterDial
    {
        public Counter2Dial()
            : base(2)
        {
        }
    }

    public class Counter3Up : CounterButton
    {
        public Counter3Up()
            : base(3, +1)
        {
        }
    }

    public class Counter3Down : CounterButton
    {
        public Counter3Down()
            : base(3, -1)
        {
        }
    }

    public class Counter3Dial : CounterDial
    {
        public Counter3Dial()
            : base(3)
        {
        }
    }

    public class Counter4Up : CounterButton
    {
        public Counter4Up()
            : base(4, +1)
        {
        }
    }

    public class Counter4Down : CounterButton
    {
        public Counter4Down()
            : base(4, -1)
        {
        }
    }

    public class Counter4Dial : CounterDial
    {
        public Counter4Dial()
            : base(4)
        {
        }
    }

    public class Counter5Up : CounterButton
    {
        public Counter5Up()
            : base(5, +1)
        {
        }
    }

    public class Counter5Down : CounterButton
    {
        public Counter5Down()
            : base(5, -1)
        {
        }
    }

    public class Counter5Dial : CounterDial
    {
        public Counter5Dial()
            : base(5)
        {
        }
    }

    public class Counter6Up : CounterButton
    {
        public Counter6Up()
            : base(6, +1)
        {
        }
    }

    public class Counter6Down : CounterButton
    {
        public Counter6Down()
            : base(6, -1)
        {
        }
    }

    public class Counter6Dial : CounterDial
    {
        public Counter6Dial()
            : base(6)
        {
        }
    }

    public class Counter7Up : CounterButton
    {
        public Counter7Up()
            : base(7, +1)
        {
        }
    }

    public class Counter7Down : CounterButton
    {
        public Counter7Down()
            : base(7, -1)
        {
        }
    }

    public class Counter7Dial : CounterDial
    {
        public Counter7Dial()
            : base(7)
        {
        }
    }

    public class Counter8Up : CounterButton
    {
        public Counter8Up()
            : base(8, +1)
        {
        }
    }

    public class Counter8Down : CounterButton
    {
        public Counter8Down()
            : base(8, -1)
        {
        }
    }

    public class Counter8Dial : CounterDial
    {
        public Counter8Dial()
            : base(8)
        {
        }
    }
}
