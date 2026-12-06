// Prueba de carga con k6: genera tráfico real (incluye solicitudes inválidas para ver 4xx en el dashboard).
// Uso local:  k6 run -e BASE_URL=http://localhost:3000 monitoreo/carga.js
import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE_URL || "http://localhost:3000";

export const options = {
  stages: [
    { duration: "1m", target: 10 },
    { duration: "2m", target: 25 },
    { duration: "1m", target: 0 },
  ],
  thresholds: {
    http_req_duration: ["p(95)<300"],
    checks: ["rate>0.95"],
  },
};

export default function () {
  check(http.get(`${BASE}/health`), { "health 200": (r) => r.status === 200 });
  check(http.get(`${BASE}/api/temas`), { "temas 200": (r) => r.status === 200 });
  check(http.get(`${BASE}/api/preguntas?tema=matematicas`), { "preguntas 200": (r) => r.status === 200 });
  const s = http.post(`${BASE}/api/simulacros`, JSON.stringify({ tema: "ciencias", cantidad: 3 }),
    { headers: { "Content-Type": "application/json" } });
  check(s, { "simulacro 201": (r) => r.status === 201 });
  if (Math.random() < 0.1) {
    // Solicitud inválida a propósito (tema inexistente) para alimentar el panel de errores 4xx.
    http.post(`${BASE}/api/simulacros`, JSON.stringify({ tema: "nada", cantidad: 2 }),
      { headers: { "Content-Type": "application/json" }, responseCallback: http.expectedStatuses(400) });
  }
  sleep(0.5);
}
