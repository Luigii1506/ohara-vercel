namespace Loupedeck.OharaPlugin
{
    using System;
    using System.Threading.Tasks;

    // Un botón por efecto/control del live (mismas acciones que el Live Desk).
    public abstract class EffectButton : PluginDynamicCommand
    {
        private readonly String _label;
        private readonly Object _payload;
        private readonly String _icon;
        private readonly BitmapColor _color;

        protected EffectButton(String label, String description, Object payload, String icon, BitmapColor color)
            : base(label, description, "Ohara · Efectos")
        {
            this._label = label;
            this._payload = payload;
            this._icon = icon;
            this._color = color;
            OharaClient.StateChanged += () => this.ActionImageChanged();
        }

        protected override void RunCommand(String actionParameter)
        {
            PluginLog.Info($"Ohara: botón {this._label}");
            Task.Run(() => OharaClient.SendAsync(this._payload));
        }

        protected override String GetCommandDisplayName(String actionParameter, PluginImageSize imageSize) =>
            this.KeyText().Replace("\n", " ", StringComparison.Ordinal);

        protected override BitmapImage GetCommandImage(String actionParameter, PluginImageSize imageSize)
        {
            try
            {
                return OharaClient.LastError != null
                    ? KeyArt.Error(imageSize)
                    : KeyArt.Effect(imageSize, this.KeyIcon(), this.KeyColor(), this.KeyText());
            }
            catch (Exception ex)
            {
                PluginLog.Error(ex, $"Ohara: no pude dibujar {this._label}");
                return null;
            }
        }

        /// <summary>Texto de la tecla, sin emojis (la pantalla no los dibuja).</summary>
        protected virtual String KeyText() => KeyArt.Wrap(KeyArt.StripEmoji(this._label));

        protected virtual String KeyIcon() => this._icon;

        protected virtual BitmapColor KeyColor() => this._color;
    }

    public class ConfettiButton : EffectButton
    {
        public ConfettiButton()
            : base("🎊 Confeti", "Lanza confeti en el overlay", new { action = "confetti" }, KeyArt.IconConfetti, new BitmapColor(147, 51, 234))
        {
        }
    }

    public class SoldButton : EffectButton
    {
        public SoldButton()
            : base("💰 Vendido", "Combo Vendido", new { action = "trigger_combo", combo = "sold" }, KeyArt.IconMoney, new BitmapColor(22, 163, 74))
        {
        }
    }

    public class HypeButton : EffectButton
    {
        public HypeButton()
            : base("🔥 Hype", "Combo Hype", new { action = "trigger_combo", combo = "hype" }, KeyArt.IconFlame, new BitmapColor(234, 88, 12))
        {
        }
    }

    public class GgButton : EffectButton
    {
        public GgButton()
            : base("🏆 GG", "Combo GG", new { action = "trigger_combo", combo = "gg" }, KeyArt.IconTrophy, new BitmapColor(202, 138, 4))
        {
        }
    }

    public class PullButton : EffectButton
    {
        public PullButton()
            : base("🃏 Pull", "Combo Pull", new { action = "trigger_combo", combo = "pull" }, KeyArt.IconCard, new BitmapColor(37, 99, 235))
        {
        }
    }

    public class ToggleCountersButton : EffectButton
    {
        public ToggleCountersButton()
            : base("👁 Contadores on/off", "Muestra u oculta todos los contadores en el stream", new { action = "toggle_counters" }, KeyArt.IconEye, new BitmapColor(13, 148, 136))
        {
        }

        protected override String KeyText() =>
            OharaClient.State == null ? "Contadores"
            : OharaClient.CountersEnabled ? "Contadores\nON" : "Contadores\nOFF";

        protected override String KeyIcon() =>
            OharaClient.State != null && !OharaClient.CountersEnabled ? KeyArt.IconEyeOff : KeyArt.IconEye;

        protected override BitmapColor KeyColor() =>
            OharaClient.State != null && !OharaClient.CountersEnabled ? new BitmapColor(63, 63, 70) : new BitmapColor(13, 148, 136);
    }

    public class ResetCountersButton : EffectButton
    {
        public ResetCountersButton()
            : base("🔄 Contadores a 0", "Pone todos los contadores en 0", new { action = "reset_counters" }, KeyArt.IconReset, new BitmapColor(71, 85, 105))
        {
        }
    }

    public class ClearCardButton : EffectButton
    {
        public ClearCardButton()
            : base("❌ Quitar carta", "Quita la carta en vivo del overlay", new { action = "clear_card" }, KeyArt.IconNoCard, new BitmapColor(185, 28, 28))
        {
        }
    }

    public class ClearScenesButton : EffectButton
    {
        public ClearScenesButton()
            : base("🧹 Limpiar escenas", "Quita todas las escenas/efectos del overlay", new { action = "clear_scenes" }, KeyArt.IconBroom, new BitmapColor(82, 82, 91))
        {
        }
    }
}
