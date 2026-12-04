namespace Loupedeck.OharaPlugin
{
    using System;
    using System.Threading.Tasks;

    /// <summary>
    /// Botones de contadores. Cada botón apunta a una POSICIÓN (1–8) de la lista
    /// del Live Desk y muestra en vivo el nombre y el valor ("AA · 12").
    /// </summary>
    public abstract class CounterCommandBase : PluginDynamicCommand
    {
        private readonly Int32 _delta;

        protected CounterCommandBase(String displayName, String description, Int32 delta)
            : base(displayName, description, "Ohara · Contadores")
        {
            this._delta = delta;
            for (var position = 1; position <= 8; position++)
            {
                this.AddParameter(position.ToString(), $"Contador {position} ({(delta > 0 ? "+" : "−")}1)", "Ohara · Contadores");
            }
            OharaClient.StateChanged += () => this.ActionImageChanged();
        }

        protected override void RunCommand(String actionParameter)
        {
            if (!Int32.TryParse(actionParameter, out var position))
            {
                return;
            }
            var action = this._delta > 0 ? "increment_counter" : "decrement_counter";
            Task.Run(() => OharaClient.SendAsync(new { action, counter = position, amount = 1 }));
        }

        protected override String GetCommandDisplayName(String actionParameter, PluginImageSize imageSize)
        {
            if (OharaClient.LastError != null)
            {
                return "Ohara\n⚠️";
            }
            if (!Int32.TryParse(actionParameter, out var position) || OharaClient.GetCounter(position) is not { } counter)
            {
                return $"Contador {actionParameter}\n—";
            }
            var name = counter.GetProperty("name").GetString();
            var value = counter.GetProperty("value").GetInt32();
            var sign = this._delta > 0 ? "+" : "−";
            return $"{name} {sign}\n{value}";
        }
    }

    public class CounterUpCommand : CounterCommandBase
    {
        public CounterUpCommand()
            : base("Contador +1", "Suma 1 al contador de esa posición en el Live Desk", +1)
        {
        }
    }

    public class CounterDownCommand : CounterCommandBase
    {
        public CounterDownCommand()
            : base("Contador −1", "Resta 1 al contador de esa posición en el Live Desk", -1)
        {
        }
    }

    /// <summary>Perilla: girar suma/resta al contador de esa posición.</summary>
    public class CounterDialAdjustment : PluginDynamicAdjustment
    {
        public CounterDialAdjustment()
            : base("Contador (perilla)", "Gira para sumar o restar al contador", "Ohara · Contadores", hasReset: false)
        {
            for (var position = 1; position <= 8; position++)
            {
                this.AddParameter(position.ToString(), $"Contador {position}", "Ohara · Contadores");
            }
            OharaClient.StateChanged += () => this.AdjustmentValueChanged();
        }

        protected override void ApplyAdjustment(String actionParameter, Int32 diff)
        {
            if (diff == 0 || !Int32.TryParse(actionParameter, out var position))
            {
                return;
            }
            var action = diff > 0 ? "increment_counter" : "decrement_counter";
            Task.Run(() => OharaClient.SendAsync(new { action, counter = position, amount = Math.Abs(diff) }));
        }

        protected override String GetAdjustmentValue(String actionParameter)
        {
            if (!Int32.TryParse(actionParameter, out var position) || OharaClient.GetCounter(position) is not { } counter)
            {
                return "—";
            }
            return counter.GetProperty("value").GetInt32().ToString();
        }
    }
}
