namespace Loupedeck.OharaPlugin
{
    using System;
    using System.IO;
    using System.Net.Http;
    using System.Net.Http.Headers;
    using System.Text;
    using System.Text.Json;
    using System.Threading;
    using System.Threading.Tasks;

    /// <summary>
    /// Cliente de Ohara para el plugin de Logitech.
    /// Habla con POST/GET https://www.oharatcg.com/api/live/device usando la
    /// llave LIVE_DEVICE_KEY. La configuración vive FUERA del código, en
    /// ~/.ohara/live-device.json:
    ///   { "baseUrl": "https://www.oharatcg.com", "key": "TU_LLAVE" }
    /// Cada 2 s consulta el estado para que los botones muestren los valores.
    /// </summary>
    public static class OharaClient
    {
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(8) };
        private static Timer _timer;
        private static String _baseUrl = "https://www.oharatcg.com";
        private static String _key;
        private static String _lastRaw;

        /// <summary>Último estado recibido (null si aún no hay conexión).</summary>
        public static JsonElement? State { get; private set; }

        /// <summary>Último error (null si todo bien). Útil para mostrarlo en los botones.</summary>
        public static String LastError { get; private set; }

        /// <summary>Se dispara cada vez que llega un estado nuevo o cambia el error.</summary>
        public static event Action StateChanged;

        public static String ConfigPath =>
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".ohara", "live-device.json");

        public static void Start()
        {
            LoadConfig();
            PluginLog.Info($"Ohara: config {ConfigPath} baseUrl={_baseUrl} key={(String.IsNullOrWhiteSpace(_key) ? "FALTA" : "ok")}");
            _timer = new Timer(async _ => await RefreshAsync(), null, TimeSpan.Zero, TimeSpan.FromSeconds(2));
        }

        public static void Stop()
        {
            _timer?.Dispose();
            _timer = null;
        }

        private static void LoadConfig()
        {
            try
            {
                if (!File.Exists(ConfigPath))
                {
                    SetError($"Falta {ConfigPath}");
                    return;
                }
                using var doc = JsonDocument.Parse(File.ReadAllText(ConfigPath));
                if (doc.RootElement.TryGetProperty("baseUrl", out var url) && url.GetString() is String u && u.Length > 0)
                {
                    _baseUrl = u.TrimEnd('/');
                }
                if (doc.RootElement.TryGetProperty("key", out var key))
                {
                    _key = key.GetString();
                }
                if (String.IsNullOrWhiteSpace(_key))
                {
                    SetError("Falta \"key\" en live-device.json");
                }
            }
            catch (Exception ex)
            {
                SetError($"Config inválida: {ex.Message}");
            }
        }

        private static HttpRequestMessage NewRequest(HttpMethod method)
        {
            var request = new HttpRequestMessage(method, $"{_baseUrl}/api/live/device");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _key ?? "");
            return request;
        }

        public static async Task RefreshAsync()
        {
            if (String.IsNullOrWhiteSpace(_key))
            {
                return;
            }
            try
            {
                using var response = await Http.SendAsync(NewRequest(HttpMethod.Get));
                await HandleResponseAsync(response);
            }
            catch (Exception ex)
            {
                SetError($"Sin conexión: {ex.Message}");
            }
        }

        /// <summary>Manda una acción (p. ej. { action = "increment_counter", counter = 1 }).</summary>
        public static async Task<JsonElement?> SendAsync(Object payload)
        {
            if (String.IsNullOrWhiteSpace(_key))
            {
                LoadConfig();
                if (String.IsNullOrWhiteSpace(_key))
                {
                    return null;
                }
            }
            try
            {
                using var request = NewRequest(HttpMethod.Post);
                var body = JsonSerializer.Serialize(payload);
                request.Content = new StringContent(body, Encoding.UTF8, "application/json");
                using var response = await Http.SendAsync(request);
                PluginLog.Info($"Ohara: POST {body} -> {(Int32)response.StatusCode}");
                return await HandleResponseAsync(response);
            }
            catch (Exception ex)
            {
                SetError($"Sin conexión: {ex.Message}");
                return null;
            }
        }

        private static async Task<JsonElement?> HandleResponseAsync(HttpResponseMessage response)
        {
            var text = await response.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(text);
            if (!response.IsSuccessStatusCode)
            {
                var message = doc.RootElement.TryGetProperty("error", out var err) ? err.GetString() : response.ReasonPhrase;
                var code = (Int32)response.StatusCode;
                // 404 (clip/contador no encontrado, fila vacía) y 409 (la fila cambió:
                // doble clic) no son caídas: no pintes todo con ⚠️. Si traen el estado
                // al día, úsalo para redibujar las teclas.
                if (code == 404 || code == 409)
                {
                    PluginLog.Warning($"Ohara: {code} {message}");
                    if (doc.RootElement.TryGetProperty("state", out var fresh) && fresh.ValueKind == JsonValueKind.Object)
                    {
                        ApplyState(fresh);
                    }
                    return null;
                }
                SetError($"{code}: {message}");
                return null;
            }
            if (doc.RootElement.TryGetProperty("state", out var state))
            {
                ApplyState(state);
            }
            return doc.RootElement.Clone();
        }

        private static void ApplyState(JsonElement state)
        {
            var raw = state.GetRawText();
            var hadError = LastError != null;
            if (hadError)
            {
                PluginLog.Info("Ohara: conectado de nuevo");
            }
            LastError = null;
            State = state.Clone();
            // Solo redibuja las teclas si algo cambió (el sondeo es cada 2 s).
            if (hadError || raw != _lastRaw)
            {
                _lastRaw = raw;
                StateChanged?.Invoke();
            }
        }

        private static void SetError(String message)
        {
            if (LastError == message)
            {
                return;
            }
            LastError = message;
            PluginLog.Warning($"Ohara: {message}");
            StateChanged?.Invoke();
        }

        /// <summary>Contador en la posición (1-based) o null.</summary>
        public static JsonElement? GetCounter(Int32 position)
        {
            if (State is not JsonElement state || !state.TryGetProperty("counters", out var counters))
            {
                return null;
            }
            var index = position - 1;
            return index >= 0 && index < counters.GetArrayLength() ? counters[index] : null;
        }

        /// <summary>Fila de órdenes del stream ({ view, current, next, total, vipCount }) o null.</summary>
        public static JsonElement? Queue =>
            State is JsonElement s && s.TryGetProperty("queue", out var q) && q.ValueKind == JsonValueKind.Object ? q : null;

        /// <summary>Un elemento de la fila: "current" (la que se abre) o "next" (la que sigue).</summary>
        public static JsonElement? QueueItem(String which) =>
            Queue is JsonElement q && q.TryGetProperty(which, out var item) && item.ValueKind == JsonValueKind.Object ? item : null;

        /// <summary>Break de colores ({ active, opened, boxSize, seats }) o null.</summary>
        public static JsonElement? Break =>
            State is JsonElement s && s.TryGetProperty("colorBreak", out var b) && b.ValueKind == JsonValueKind.Object ? b : null;

        /// <summary>Lugar de un color del break ("rojo", "verde"…) o null.</summary>
        public static JsonElement? BreakSeat(String color)
        {
            var key = color switch
            {
                "rojo" => "red",
                "verde" => "green",
                "azul" => "blue",
                "morado" => "purple",
                "negro" => "black",
                "amarillo" => "yellow",
                _ => color,
            };
            if (Break is not JsonElement b || !b.TryGetProperty("seats", out var seats) || seats.ValueKind != JsonValueKind.Array)
            {
                return null;
            }
            foreach (var seat in seats.EnumerateArray())
            {
                if (seat.TryGetProperty("color", out var c) && c.GetString() == key)
                {
                    return seat;
                }
            }
            return null;
        }

        /// <summary>Duelo 1vs1 ({ active, phase, number, ready, turn, leader, a, b, winner }) o null.</summary>
        public static JsonElement? Duel =>
            State is JsonElement s && s.TryGetProperty("duel", out var d) && d.ValueKind == JsonValueKind.Object ? d : null;

        /// <summary>Un peleador del duelo ("a" = Rojo, "b" = Azul) o null.</summary>
        public static JsonElement? DuelFighter(String side) =>
            Duel is JsonElement d && d.TryGetProperty(side, out var f) && f.ValueKind == JsonValueKind.Object ? f : null;

        public static Boolean CountersEnabled =>
            State is JsonElement s && s.TryGetProperty("countersEnabled", out var e) && e.GetBoolean();
    }
}
