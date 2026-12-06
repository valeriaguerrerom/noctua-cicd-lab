// Toma las capturas de evidencia del monitoreo con Playwright (Chromium sin interfaz).
// Variables: GRAFANA_URL, GRAFANA_USER, GRAFANA_PASSWORD, PROMETHEUS_URL, SALIDA
import { chromium } from "playwright";

const { GRAFANA_URL, GRAFANA_USER, GRAFANA_PASSWORD, PROMETHEUS_URL } = process.env;
const SALIDA = process.env.SALIDA || "evidencias";
const auth = "Basic " + Buffer.from(`${GRAFANA_USER}:${GRAFANA_PASSWORD}`).toString("base64");

const navegador = await chromium.launch();
const grafana = await navegador.newContext({
  viewport: { width: 1600, height: 1000 },
  extraHTTPHeaders: { Authorization: auth },
});
const g = await grafana.newPage();

await g.goto(`${GRAFANA_URL}/d/noctua-cicd-lab?orgId=1&from=now-15m&to=now&kiosk`, { waitUntil: "networkidle" });
await g.waitForTimeout(8000);
await g.screenshot({ path: `${SALIDA}/06_grafana_dashboard.png`, fullPage: true });

await g.goto(`${GRAFANA_URL}/alerting/list?view=list&search=noctua`, { waitUntil: "networkidle" });
await g.waitForTimeout(5000);
await g.screenshot({ path: `${SALIDA}/07_grafana_reglas_alerta.png`, fullPage: true });

const p = await (await navegador.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
await p.goto(`${PROMETHEUS_URL}/targets?search=noctua`, { waitUntil: "networkidle" });
await p.waitForTimeout(3000);
await p.screenshot({ path: `${SALIDA}/08_prometheus_targets.png`, fullPage: true });

await p.goto(`${PROMETHEUS_URL}/alerts?search=noctua`, { waitUntil: "networkidle" });
await p.waitForTimeout(3000);
await p.screenshot({ path: `${SALIDA}/09_prometheus_alertas.png`, fullPage: true });

await navegador.close();
console.log("Capturas guardadas en", SALIDA);
