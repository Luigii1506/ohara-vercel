namespace Loupedeck.OharaPlugin
{
    using System;
    using System.Collections.Concurrent;
    using System.Globalization;
    using System.IO;
    using System.Text;

    /// <summary>
    /// Dibuja las teclas del Logitech. La pantalla del teclado no tiene fuente de
    /// emojis (salen rectángulos), así que los íconos son SVG propios y los textos
    /// se limpian de emojis.
    /// </summary>
    internal static class KeyArt
    {
        // Íconos (viewBox 24×24, trazo blanco).
        public const String IconConfetti =
            "<path d='M4 21 L9 9 L15 15 Z' fill='#fff' stroke='none'/>" +
            "<path d='M13 6 q2 -2 1 -4'/><path d='M18 11 q2 -1 4 0'/><path d='M16 8 l3 -3'/>" +
            "<circle cx='20' cy='3' r='1.2' fill='#fff' stroke='none'/><circle cx='11' cy='3' r='1' fill='#fff' stroke='none'/>" +
            "<circle cx='21' cy='15' r='1' fill='#fff' stroke='none'/>";

        public const String IconMoney =
            "<circle cx='12' cy='12' r='9.5'/>" +
            "<path d='M15.5 8.5 c-1 -1.2 -6 -1.6 -6.5 0.8 c-0.6 2.8 7 1.6 6.5 4.6 c-0.4 2.6 -5.6 2.4 -7 0.6'/>" +
            "<path d='M12 5.5 v13'/>";

        public const String IconFlame =
            "<path d='M12 2 c1 4 6 6 6 12 a6 6 0 0 1 -12 0 c0 -3 1.5 -5 3 -6 c0 2 1 3 2 3.5 c0 -3 -0.5 -6 1 -9.5 Z' fill='#fff' stroke='none'/>";

        public const String IconTrophy =
            "<path d='M7 3 h10 v6 a5 5 0 0 1 -10 0 Z' fill='#fff' stroke='none'/>" +
            "<path d='M7 5 H4 v2 a3 3 0 0 0 3 3'/><path d='M17 5 h3 v2 a3 3 0 0 1 -3 3'/>" +
            "<path d='M12 14 v4'/><path d='M8 21 h8'/><path d='M9.5 18 h5 v3 h-5 Z' fill='#fff'/>";

        public const String IconCard =
            "<rect x='5' y='2.5' width='14' height='19' rx='2'/>" +
            "<path d='M12 7.5 l1.3 2.8 3 0.3 -2.3 2 0.7 3 -2.7 -1.6 -2.7 1.6 0.7 -3 -2.3 -2 3 -0.3 Z' fill='#fff' stroke='none'/>";

        public const String IconEye =
            "<path d='M2 12 s3.5 -7 10 -7 10 7 10 7 -3.5 7 -10 7 -10 -7 -10 -7 Z'/><circle cx='12' cy='12' r='3' fill='#fff'/>";

        public const String IconEyeOff =
            "<path d='M2 12 s3.5 -7 10 -7 10 7 10 7 -3.5 7 -10 7 -10 -7 -10 -7 Z'/><circle cx='12' cy='12' r='3'/><path d='M3 3 L21 21'/>";

        public const String IconReset =
            "<path d='M4 12 a8 8 0 1 0 2.5 -5.8'/><path d='M4 3 v5 h5'/>";

        public const String IconNoCard =
            "<rect x='5' y='2.5' width='14' height='19' rx='2'/><path d='M9 9 l6 6'/><path d='M15 9 l-6 6'/>";

        public const String IconBroom =
            "<path d='M19 3 L12 11'/><path d='M8 10 l6 6 -2 5 c-3 0 -7 -2 -9 -5 Z' fill='#fff' stroke='none'/>";

        public const String IconMusic =
            "<path d='M9 18 V5 l11 -2 v13'/><circle cx='6.5' cy='18' r='2.8' fill='#fff'/><circle cx='17.5' cy='16' r='2.8' fill='#fff'/>" +
            "<circle cx='3' cy='4' r='1' fill='#fff' stroke='none'/><circle cx='22' cy='21' r='1' fill='#fff' stroke='none'/>";

        public const String IconSpeaker =
            "<path d='M3 9 h4 l5 -4 v14 l-5 -4 H3 Z' fill='#fff'/><path d='M16 8.5 a5 5 0 0 1 0 7'/><path d='M19 5.5 a9 9 0 0 1 0 13'/>";

        // Corneta: boquilla, tubo con vuelta y campana.
        public const String IconHorn =
            "<path d='M2 8.5 v4'/><path d='M2 10.5 h11'/><path d='M13 10.5 c4 0 6.5 -2.5 8.5 -6 v12 c-2 -3.5 -4.5 -6 -8.5 -6 Z' fill='#fff'/>" +
            "<path d='M6 10.5 v5 a3 3 0 0 0 3 3 h2 a3 3 0 0 0 3 -3 v-4'/>";

        public const String IconBox =
            "<path d='M3 7.5 L12 3 L21 7.5 L12 12 Z' fill='#fff' stroke='none'/>" +
            "<path d='M3 7.5 v9 L12 21 V12'/><path d='M21 7.5 v9 L12 21'/>";

        public const String IconDoubleCheck =
            "<path d='M2 13 l4 4 L14 8'/><path d='M10 15.5 l1.5 1.5 L21 7.5'/>";

        public const String IconMegaphone =
            "<path d='M3 10 v4 h3 l9 5 V5 L6 10 Z' fill='#fff'/><path d='M7 14 l1.5 5 h2.5 l-1.3 -4.3'/>" +
            "<path d='M18.5 9 a4 4 0 0 1 0 6'/>";

        public const String IconLookNext =
            "<circle cx='9' cy='8' r='3.5'/><path d='M3 20 c0 -4 3 -6 6 -6 s6 2 6 6'/><path d='M16 12 h6'/><path d='M19 9 l3 3 -3 3'/>";

        public const String IconListView =
            "<rect x='3' y='3' width='7' height='18' rx='1.5' fill='#fff' stroke='none'/>" +
            "<path d='M13 6 h8'/><path d='M13 12 h8'/><path d='M13 18 h8'/>";

        // Columna de solo avatares: tres círculos apilados.
        public const String IconAvatarsView =
            "<circle cx='12' cy='5' r='3' fill='#fff' stroke='none'/>" +
            "<circle cx='12' cy='12' r='2.6'/><circle cx='12' cy='19' r='2.6'/>";

        // Dónde va la fila: columna izquierda/derecha, franja arriba/abajo (la parte llena).
        public const String IconSideLeft =
            "<rect x='3' y='3' width='7' height='18' rx='1.5' fill='#fff' stroke='none'/><rect x='3' y='3' width='18' height='18' rx='2'/>";
        public const String IconSideRight =
            "<rect x='14' y='3' width='7' height='18' rx='1.5' fill='#fff' stroke='none'/><rect x='3' y='3' width='18' height='18' rx='2'/>";
        public const String IconStripTop =
            "<rect x='3' y='3' width='18' height='6' rx='1.5' fill='#fff' stroke='none'/><rect x='3' y='3' width='18' height='18' rx='2'/>";
        public const String IconStripBottom =
            "<rect x='3' y='15' width='18' height='6' rx='1.5' fill='#fff' stroke='none'/><rect x='3' y='3' width='18' height='18' rx='2'/>";

        public const String IconStripView =
            "<rect x='3' y='4' width='18' height='5' rx='1.5' fill='#fff' stroke='none'/>" +
            "<rect x='3' y='12' width='18' height='8' rx='1.5'/>";

        private const String IconPlus = "<path d='M12 5 v14'/><path d='M5 12 h14'/>";
        private const String IconMinus = "<path d='M5 12 h14'/>";
        private const String IconWarning = "<path d='M12 3 L22 20 H2 Z'/><path d='M12 9 v5'/><circle cx='12' cy='17' r='0.6' fill='#fff'/>";

        private static readonly ConcurrentDictionary<String, BitmapImage> SvgCache = new ConcurrentDictionary<String, BitmapImage>();

        private static BitmapImage Svg(String body, Single strokeWidth = 2f) =>
            SvgCache.GetOrAdd($"{strokeWidth}|{body}", _ => BitmapImage.FromSvg(
                "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' width='128' height='128' fill='none' " +
                $"stroke='#fff' stroke-width='{strokeWidth.ToString(CultureInfo.InvariantCulture)}' stroke-linecap='round' stroke-linejoin='round'>{body}</svg>"));

        /// <summary>Tecla de efecto: fondo de color, ícono arriba, texto abajo.</summary>
        public static BitmapImage Effect(PluginImageSize size, String iconSvg, BitmapColor background, String text)
        {
            using var b = new BitmapBuilder(size);
            var w = b.Width;
            var h = b.Height;
            b.Clear(background);
            var icon = (Int32)(h * 0.46);
            b.DrawImage(Svg(iconSvg), (w - icon) / 2, (Int32)(h * 0.1), icon, icon);
            b.DrawText(text, 0, (Int32)(h * 0.6), w, (Int32)(h * 0.36), BitmapColor.White, FontFor(text, h, 0.17f));
            return Save(b, $"effect-{Slug(text)}");
        }

        /// <summary>Tecla de contador: nombre arriba, número grande, + verde / − rojo.</summary>
        public static BitmapImage Counter(PluginImageSize size, String label, Int32? value, Int32 delta)
        {
            using var b = new BitmapBuilder(size);
            var w = b.Width;
            var h = b.Height;
            var plus = delta > 0;
            b.Clear(plus ? new BitmapColor(20, 83, 45) : new BitmapColor(127, 29, 29));
            b.DrawText(label, 2, (Int32)(h * 0.04), w - 4, (Int32)(h * 0.26), new BitmapColor(255, 255, 255, 220), FontFor(label, h, 0.16f));
            b.DrawText(value?.ToString(CultureInfo.InvariantCulture) ?? "-", 0, (Int32)(h * 0.28), w, (Int32)(h * 0.42), BitmapColor.White, (Int32)(h * 0.34));
            var badge = (Int32)(h * 0.24);
            var badgeX = (w - badge) / 2;
            var badgeY = (Int32)(h * 0.72);
            b.FillCircle(badgeX + (badge / 2f), badgeY + (badge / 2f), badge / 2f, plus ? new BitmapColor(34, 197, 94) : new BitmapColor(239, 68, 68));
            var sign = (Int32)(badge * 0.8);
            b.DrawImage(Svg(plus ? IconPlus : IconMinus, 3.5f), badgeX + ((badge - sign) / 2), badgeY + ((badge - sign) / 2), sign, sign);
            return Save(b, $"counter-{Slug(label)}-{(plus ? "up" : "down")}");
        }

        /// <summary>Tecla de la fila: etiqueta arriba, texto principal grande, detalle abajo.</summary>
        public static BitmapImage Queue(PluginImageSize size, String top, String main, String bottom, BitmapColor background)
        {
            using var b = new BitmapBuilder(size);
            var w = b.Width;
            var h = b.Height;
            b.Clear(background);
            b.DrawText(top, 2, (Int32)(h * 0.05), w - 4, (Int32)(h * 0.22), new BitmapColor(255, 255, 255, 210), FontFor(top, h, 0.15f));
            b.DrawText(main, 2, (Int32)(h * 0.28), w - 4, (Int32)(h * 0.40), BitmapColor.White, FontFor(main, h, 0.24f));
            if (!String.IsNullOrEmpty(bottom))
            {
                b.DrawText(bottom, 2, (Int32)(h * 0.70), w - 4, (Int32)(h * 0.25), BitmapColor.White, FontFor(bottom, h, 0.16f));
            }
            return Save(b, $"queue-{Slug(top)}");
        }

        /// <summary>Recorta un nombre largo para que se lea en la tecla.</summary>
        public static String Short(String text, Int32 max = 11)
        {
            var clean = StripEmoji(text ?? "");
            return clean.Length <= max ? clean : clean.Substring(0, max - 1) + "…";
        }

        /// <summary>Tecla de error (sin conexión / llave mala).</summary>
        public static BitmapImage Error(PluginImageSize size)
        {
            using var b = new BitmapBuilder(size);
            var w = b.Width;
            var h = b.Height;
            b.Clear(new BitmapColor(60, 40, 0));
            var icon = (Int32)(h * 0.46);
            b.DrawImage(Svg(IconWarning), (w - icon) / 2, (Int32)(h * 0.1), icon, icon);
            b.DrawText("Ohara", 0, (Int32)(h * 0.6), w, (Int32)(h * 0.36), BitmapColor.White, (Int32)(h * 0.17));
            return b.ToImage();
        }

        /// <summary>Quita emojis y símbolos que la pantalla del teclado no puede dibujar.</summary>
        public static String StripEmoji(String text)
        {
            if (String.IsNullOrEmpty(text))
            {
                return "";
            }
            var sb = new StringBuilder();
            var e = StringInfo.GetTextElementEnumerator(text);
            while (e.MoveNext())
            {
                var el = (String)e.Current;
                var c = el[0];
                var cat = CharUnicodeInfo.GetUnicodeCategory(c);
                var isEmoji = Char.IsSurrogate(c)
                    || cat == UnicodeCategory.OtherSymbol
                    || (c >= '←' && c <= '⯿')
                    || c == '️' || c == '‍' || c == '⃣';
                if (!isEmoji)
                {
                    sb.Append(el);
                }
            }
            return String.Join(" ", sb.ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries));
        }

        /// <summary>Parte textos largos en dos líneas por el espacio más cercano al centro.</summary>
        public static String Wrap(String text)
        {
            if (text.Length <= 9 || text.Contains('\n'))
            {
                return text;
            }
            var mid = text.Length / 2;
            var best = -1;
            for (var i = 0; i < text.Length; i++)
            {
                if (text[i] == ' ' && (best < 0 || Math.Abs(i - mid) < Math.Abs(best - mid)))
                {
                    best = i;
                }
            }
            return best < 0 ? text : text.Substring(0, best) + "\n" + text.Substring(best + 1);
        }

        private static Int32 FontFor(String text, Int32 height, Single ratio)
        {
            var longest = 0;
            foreach (var line in (text ?? "").Split('\n'))
            {
                longest = Math.Max(longest, line.Length);
            }
            var size = height * ratio;
            if (longest > 7)
            {
                size *= 7f / longest;
            }
            return Math.Max(9, (Int32)size);
        }

        private static String Slug(String text)
        {
            var sb = new StringBuilder();
            foreach (var c in (text ?? "").ToLowerInvariant())
            {
                sb.Append(Char.IsLetterOrDigit(c) ? c : '-');
            }
            return sb.ToString();
        }

        // Diagnóstico: si existe ~/.ohara/debug-keys/, guarda cada tecla como PNG.
        private static BitmapImage Save(BitmapBuilder b, String name)
        {
            try
            {
                var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".ohara", "debug-keys");
                if (Directory.Exists(dir))
                {
                    File.WriteAllBytes(Path.Combine(dir, $"{name}-{b.Width}.png"), b.ToArray(BitmapImageFormat.Png));
                }
            }
            catch (Exception ex)
            {
                PluginLog.Warning($"Ohara: no pude guardar la tecla de prueba: {ex.Message}");
            }
            return b.ToImage();
        }
    }
}
