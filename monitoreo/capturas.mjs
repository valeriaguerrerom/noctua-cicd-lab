// Toma las capturas de evidencia del monitoreo con Playwright (Chromium sin interfaz).
// Variables: GRAFANA_URL, GRAFANA_USER, GRAFANA_PASSWORD, PROMETHEUS_URL, SALIDA
// Grafana mantiene conexiones abiertas (refresco y live), por eso se espera "load" y un tiempo fijo,
// no "networkidle". Cada captura es independiente: si una falla, las demás se toman igual.
import { chromium } from "playwright";

const { GRAFANA_URL, GRAFANA_USER, GRAFANA_PASSWORD, PROMETHEUS_URL } = process.env;
const SALIDA = process.env.SALIDA || "evidencias";
const auth = "Basic " + Buffer.from(`${GRAFANA_USER}:${GRAFANA_PASSWORD}`).toString("base64");

const navegador = await chromium.launch();
const grafana = await navegador.newContext({ viewport: { width: 1600, height: 1000 }, extraHTTPHeaders: { Authorization: auth } });
const prometheus = await navegador.newContext({ viewport: { width: 1600, height: 1000 } });

let fallas = 0;
async function capturar(contexto, url, archivo, esperaMs, selector) {
  const pagina = await contexto.newPage();
  try {
    await pagina.goto(url, { waitUntil: "load", timeout: 60000 });
    if (selector) await pagina.waitForSelector(selector, { timeout: 60000 }).catch(() => {});
    await pagina.waitForTimeout(esperaMs);
    await pagina.screenshot({ path: `${SALIDA}/${archivo}`, fullPage: true });
    console.log("Captura lista:", archivo);
  } catch (error) {
    fallas += 1;
    console.log(`No se pudo capturar ${archivo}: ${error.message}`);
  } finally {
    await pagina.close();
  }
}

await capturar(grafana, `${GRAFANA_URL}/d/noctua-cicd-lab?orgId=1&from=now-15m&to=now&kiosk`, "06_grafana_dashboard.png", 15000, "text=Uso de CPU por pod");
await capturar(grafana, `${GRAFANA_URL}/alerting/list?search=noctua`, "07_grafana_reglas_alerta.png", 10000);
await capturar(prometheus, `${PROMETHEUS_URL}/targets?search=noctua`, "08_prometheus_targets.png", 5000);
await capturar(prometheus, `${PROMETHEUS_URL}/alerts`, "09_prometheus_alertas.png", 5000);
await capturar(prometheus, `${PROMETHEUS_URL}/query?g0.expr=sum%20by%20(pod)%20(rate(container_cpu_usage_seconds_total%7Bnamespace%3D%22noctua%22%2Ccontainer%3D%22app%22%7D%5B1m%5D))&g0.tab=graph&g0.range_input=15m`, "10_prometheus_cpu_pods.png", 6000);

await navegador.close();
console.log(`Capturas terminadas con ${fallas} falla(s) en ${SALIDA}`);
if (fallas === 5) process.exit(1);
