// Métricas de la aplicación en formato Prometheus.
// Expone las métricas por defecto de Node.js (CPU, memoria, event loop, GC)
// y dos métricas HTTP propias que alimentan los SLO de latencia, errores y tráfico.
const client = require("prom-client");

const registro = new client.Registry();
registro.setDefaultLabels({ app: "noctua-cicd-lab" });
client.collectDefaultMetrics({ register: registro });

const solicitudesTotales = new client.Counter({
  name: "http_requests_total",
  help: "Total de solicitudes HTTP atendidas",
  labelNames: ["method", "route", "status_code"],
  registers: [registro],
});

const duracionSolicitudes = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "Duración de las solicitudes HTTP en segundos",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
  registers: [registro],
});

// Middleware que mide cada solicitud. Usa la ruta declarada (no la URL cruda)
// para no disparar la cardinalidad de las etiquetas.
function medirSolicitudes(req, res, next) {
  if (req.path === "/metrics") return next();
  const fin = duracionSolicitudes.startTimer();
  res.on("finish", () => {
    const ruta = req.route ? req.baseUrl + req.route.path : "no_encontrada";
    const etiquetas = { method: req.method, route: ruta, status_code: String(res.statusCode) };
    solicitudesTotales.inc(etiquetas);
    fin(etiquetas);
  });
  next();
}

async function exponerMetricas(_req, res) {
  res.set("Content-Type", registro.contentType);
  res.end(await registro.metrics());
}

module.exports = { registro, medirSolicitudes, exponerMetricas };
