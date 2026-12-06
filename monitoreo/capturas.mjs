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

// Diagnóstico: datasources que ve Grafana y respuestas de las consultas del dashboard.
try {
  const r = await grafana.request.get(`${GRAFANA_URL}/api/datasources`);
  const ds = await r.json();
  console.log("Datasources:", JSON.stringify(ds.map((d) => ({ uid: d.uid, name: d.name, type: d.type }))));
} catch (error) {
  console.log("No se pudieron listar datasources:", error.message);
}
{
  const pagina = await grafana.newPage();
  let consultas = 0;
  pagina.on("response", (resp) => {
    if (resp.url().includes("/api/ds/query")) {
      consultas += 1;
      if (consultas <= 3) console.log("ds/query", resp.status());
    }
  });
  pagina.on("console", (m) => { if (m.type() === "error") console.log("consola:", m.text().slice(0, 200)); });
  try {
    await pagina.goto(`${GRAFANA_URL}/d/noctua-cicd-lab?orgId=1&from=now-15m&to=now&kiosk`, { waitUntil: "load", timeout: 60000 });
    await pagina.waitForTimeout(10000);
    // Recorre la página para que Grafana cargue los paneles que están fuera de la vista.
    for (let y = 0; y <= 3000; y += 500) { await pagina.mouse.wheel(0, 500); await pagina.waitForTimeout(1500); }
    await pagina.evaluate("window.scrollTo(0, 0)");
    await pagina.waitForTimeout(8000);
    await pagina.screenshot({ path: `${SALIDA}/06_grafana_dashboard.png`, fullPage: true });
    console.log(`Captura lista: 06_grafana_dashboard.png (${consultas} consultas a Prometheus)`);
  } catch (error) {
    fallas += 1;
    console.log("No se pudo capturar 06_grafana_dashboard.png:", error.message);
  } finally {
    await pagina.close();
  }
}
const panelCpu = `${GRAFANA_URL}/d-solo/noctua-cicd-lab?orgId=1&from=now-15m&to=now&panelId=7`;
await capturar(grafana, panelCpu, "06b_grafana_panel_cpu.png", 12000);
const explorar = `${GRAFANA_URL}/explore?orgId=1&schemaVersion=1&panes=` + encodeURIComponent(JSON.stringify({ a: { datasource: "prometheus",
  queries: [{ refId: "A", datasource: { type: "prometheus", uid: "prometheus" },
    expr: 'sum by (status_code) (rate(http_requests_total{app="noctua-cicd-lab"}[1m]))' }], range: { from: "now-15m", to: "now" } } }));
await capturar(grafana, explorar, "06c_grafana_explore_solicitudes.png", 12000);
await capturar(grafana, `${GRAFANA_URL}/alerting/list?search=noctua`, "07_grafana_reglas_alerta.png", 10000);
await capturar(prometheus, `${PROMETHEUS_URL}/targets?search=noctua`, "08_prometheus_targets.png", 5000);
await capturar(prometheus, `${PROMETHEUS_URL}/alerts`, "09_prometheus_alertas.png", 5000);
await capturar(prometheus, `${PROMETHEUS_URL}/query?g0.expr=sum%20by%20(pod)%20(rate(container_cpu_usage_seconds_total%7Bnamespace%3D%22noctua%22%2Ccontainer%3D%22app%22%7D%5B1m%5D))&g0.tab=graph&g0.range_input=15m`, "10_prometheus_cpu_pods.png", 6000);

await navegador.close();
console.log(`Capturas terminadas con ${fallas} falla(s) en ${SALIDA}`);
if (fallas >= 6) process.exit(1);
