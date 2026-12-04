namespace Loupedeck.OharaPlugin
{
    using System;
    using System.Threading.Tasks;

    /// <summary>
    /// Botones de efectos y controles del live. Cada parámetro es una acción
    /// de /api/live/device (las mismas del Live Desk).
    /// </summary>
    public class EffectCommand : PluginDynamicCommand
    {
        private static readonly (String Id, String Name, Object Payload)[] Effects =
        {
            ("confetti", "🎊 Confeti", new { action = "confetti" }),
            ("sold", "💰 Vendido", new { action = "trigger_combo", combo = "sold" }),
            ("hype", "🔥 Hype", new { action = "trigger_combo", combo = "hype" }),
            ("gg", "🏆 GG", new { action = "trigger_combo", combo = "gg" }),
            ("pull", "🃏 Pull", new { action = "trigger_combo", combo = "pull" }),
            ("toggle_counters", "👁 Contadores on/off", new { action = "toggle_counters" }),
            ("reset_counters", "🔄 Contadores a 0", new { action = "reset_counters" }),
            ("clear_card", "❌ Quitar carta", new { action = "clear_card" }),
            ("clear_scenes", "🧹 Limpiar escenas", new { action = "clear_scenes" }),
        };

        public EffectCommand()
            : base("Efecto Ohara", "Dispara un efecto o control del live", "Ohara · Efectos")
        {
            foreach (var effect in Effects)
            {
                this.AddParameter(effect.Id, effect.Name, "Ohara · Efectos");
            }
            OharaClient.StateChanged += () => this.ActionImageChanged();
        }

        protected override void RunCommand(String actionParameter)
        {
            foreach (var effect in Effects)
            {
                if (effect.Id == actionParameter)
                {
                    Task.Run(() => OharaClient.SendAsync(effect.Payload));
                    return;
                }
            }
        }

        protected override String GetCommandDisplayName(String actionParameter, PluginImageSize imageSize)
        {
            if (actionParameter == "toggle_counters" && OharaClient.State != null)
            {
                return OharaClient.CountersEnabled ? "👁 Contadores\nON" : "🙈 Contadores\nOFF";
            }
            foreach (var effect in Effects)
            {
                if (effect.Id == actionParameter)
                {
                    return effect.Name.Replace(" ", "\n", StringComparison.Ordinal);
                }
            }
            return actionParameter;
        }
    }
}
