namespace Loupedeck.OharaPlugin
{
    using System;
    using System.Text.Json;
    using System.Threading.Tasks;

    // Botones de sonido: reproducen un clip de la biblioteca del Live Desk por su
    // nombre (como aparece en el desk). Opcional: N ráfagas de confeti a la vez.
    // Al terminar el clip mandan end_clip para quitar la escena (igual que el
    // auto-stop del desk), así no se repite si OBS recarga el overlay.
    public abstract class ClipButton : PluginDynamicCommand
    {
        private readonly String _clip;
        private readonly Int32 _confetti;
        private readonly String _label;
        private readonly String _icon;
        private readonly BitmapColor _color;

        protected ClipButton(String clip, String label, String description, Int32 confetti, String icon, BitmapColor color)
            : base(label, description, "Ohara · Sonidos")
        {
            this._clip = clip;
            this._confetti = confetti;
            this._label = label;
            this._icon = icon;
            this._color = color;
            OharaClient.StateChanged += () => this.ActionImageChanged();
        }

        protected override void RunCommand(String actionParameter)
        {
            PluginLog.Info($"Ohara: botón sonido {this._clip}");
            Task.Run(this.PlayAsync);
        }

        private async Task PlayAsync()
        {
            var response = this._confetti > 0
                ? await OharaClient.SendAsync(new { action = "play_clip", clip = this._clip, confetti = this._confetti })
                : await OharaClient.SendAsync(new { action = "play_clip", clip = this._clip });
            if (response is not JsonElement root
                || !root.TryGetProperty("clip", out var clip)
                || !clip.TryGetProperty("triggeredAt", out var t) || t.ValueKind != JsonValueKind.String
                || !clip.TryGetProperty("durationMs", out var d) || !d.TryGetInt32(out var durationMs))
            {
                return;
            }
            var triggeredAt = t.GetString();
            await Task.Delay(durationMs + 500);
            await OharaClient.SendAsync(new { action = "end_clip", triggeredAt });
        }

        protected override String GetCommandDisplayName(String actionParameter, PluginImageSize imageSize) => this._label;

        protected override BitmapImage GetCommandImage(String actionParameter, PluginImageSize imageSize)
        {
            try
            {
                return OharaClient.LastError != null
                    ? KeyArt.Error(imageSize)
                    : KeyArt.Effect(imageSize, this._icon, this._color, this._label);
            }
            catch (Exception ex)
            {
                PluginLog.Error(ex, $"Ohara: no pude dibujar {this._label}");
                return null;
            }
        }
    }

    public class ZeldaConfettiButton : ClipButton
    {
        public ZeldaConfettiButton()
            : base("zelda", "Zelda", "Sonido Zelda + 3 ráfagas de confeti", 3, KeyArt.IconMusic, new BitmapColor(147, 51, 234))
        {
        }
    }

    public class RisserButton : ClipButton
    {
        public RisserButton()
            : base("risser", "Risser", "Sonido risser", 0, KeyArt.IconSpeaker, new BitmapColor(219, 39, 119))
        {
        }
    }

    public class FaaaButton : ClipButton
    {
        public FaaaButton()
            : base("faaa", "Faaa", "Sonido faaa", 0, KeyArt.IconSpeaker, new BitmapColor(37, 99, 235))
        {
        }
    }

    public class CornetaButton : ClipButton
    {
        public CornetaButton()
            : base("corneta", "Corneta", "Sonido corneta", 0, KeyArt.IconHorn, new BitmapColor(8, 145, 178))
        {
        }
    }
}
