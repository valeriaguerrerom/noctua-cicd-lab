# Noctua CI/CD Lab

![CI](https://github.com/valeriaguerrerom/noctua-cicd-lab/actions/workflows/ci.yml/badge.svg)
![CD](https://github.com/valeriaguerrerom/noctua-cicd-lab/actions/workflows/cd.yml/badge.svg)

Aplicación web pequeña de simulacros (banco de preguntas por tema, armado de un simulacro y calificación) que sirve como proyecto del laboratorio técnico de Fundamentos DevOps. En la Unidad 2 se construyó la integración continua. En la Unidad 3 se completa el ciclo con entrega continua hasta Kubernetes, seguridad con SonarQube y Snyk, y monitoreo con Prometheus y Grafana.

Autora: Valeria Sofía Guerrero Mejía · Maestría en Inteligencia Artificial · Universidad de La Sabana

## Flujo CI/CD

```
 git push / PR ─► GitHub ─► CI (GitHub Actions, ci.yml)                   CD (GitHub Actions cd.yml y Jenkinsfile)
                            ├─ ESLint + Jest con cobertura (Node 20 y 22)  ├─ imagen inmutable en GHCR (tag = sha)
                            ├─ SonarQube Cloud (Quality Gate)              ├─ clúster Kubernetes (kind)
                            ├─ Snyk Open Source + Snyk IaC                 ├─ kube-prometheus-stack (Helm)
                            ├─ npm audit + Trivy (repo e imagen)           ├─ rolling update + rollout status
                            └─ docker build + prueba de humo               ├─ ServiceMonitor, alertas y dashboard
                                                                           ├─ tráfico real con k6
                                                                           └─ capturas de Grafana y Prometheus
```

1. Cada `push` o `pull request` hacia `main` o `develop` dispara `.github/workflows/ci.yml`.
2. Cuando la CI termina en verde sobre `main`, se dispara `.github/workflows/cd.yml`. Publica la imagen en GitHub Container Registry con el sha del commit como tag inmutable, la despliega en un clúster Kubernetes efímero (kind) con el stack de monitoreo, genera carga con k6 y guarda las evidencias como artefacto `evidencias-cd-monitoreo`.
3. El `Jenkinsfile` es el CD para un clúster propio (EKS, AKS, GKE o minikube). Corre pruebas, Snyk, construye y publica en Docker Hub, despliega con rollback automático si el rollout falla y aplica el monitoreo.

## Estructura

| Ruta | Contenido |
|---|---|
| `src/` | API en Express (`app.js`), métricas Prometheus (`metricas.js`) y lógica del banco de preguntas |
| `public/` | Interfaz web sencilla |
| `tests/` | Pruebas unitarias y de API con Jest y Supertest |
| `.github/workflows/ci.yml` | Pipeline de CI |
| `.github/workflows/cd.yml` | Pipeline de CD a Kubernetes con monitoreo |
| `Jenkinsfile` | Pipeline de CD en Jenkins |
| `Dockerfile` | Imagen de producción en dos etapas, sin usuario root |
| `k8s/` | Namespace, Deployment endurecido y Service (`kubectl apply -k k8s/`) |
| `k8s/monitoreo/` | ServiceMonitor y reglas de alerta (PrometheusRule) |
| `monitoreo/` | Dashboard de Grafana versionado, Prometheus y Grafana en docker compose, valores de Helm, carga k6 y script de capturas |
| `jenkins/docker-compose.yml` | Jenkins local para pruebas |
| `docs/` | Documentación técnica y capturas |

## Correr en local

```bash
npm ci
npm run lint
npm test
npm start          # http://localhost:3000  ·  métricas en http://localhost:3000/metrics
```

## Monitoreo

### Local (docker compose)

```bash
docker compose -f monitoreo/docker-compose.yml up -d --build
k6 run -e BASE_URL=http://localhost:3000 monitoreo/carga.js     # opcional, genera tráfico
```

Prometheus queda en http://localhost:9090 y Grafana en http://localhost:3001 (usuario `admin`, clave en la variable `GRAFANA_ADMIN_PASSWORD`). El datasource y el dashboard se aprovisionan solos desde `monitoreo/grafana/`.

### Kubernetes

```bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm upgrade --install monitoreo prometheus-community/kube-prometheus-stack \
  -n monitoreo --create-namespace -f monitoreo/kube-prometheus-stack-values.yaml
kubectl apply -k k8s/
kubectl apply -f k8s/monitoreo/
kubectl -n monitoreo create configmap noctua-dashboard \
  --from-file=monitoreo/grafana/dashboards/noctua-dashboard.json --dry-run=client -o yaml \
  | kubectl label -f - --local -o yaml grafana_dashboard=1 | kubectl apply -f -
```

El dashboard **Noctua CI/CD Lab · Monitoreo de la aplicación** muestra pods listos, disponibilidad, solicitudes por segundo, errores 5xx, latencia p50/p95/p99, reinicios, CPU y memoria por pod, fases de los pods, solicitudes por código y por ruta, y retardo del event loop. Las alertas cubren réplicas no disponibles, errores 5xx mayores al 1 %, errores 4xx mayores al 10 %, latencia p95 mayor a 300 ms y CPU por encima del 80 % del límite.

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/health` | Estado de la aplicación (probes de Kubernetes) |
| GET | `/metrics` | Métricas en formato Prometheus |
| GET | `/api/temas` | Temas disponibles |
| GET | `/api/preguntas?tema=` | Preguntas sin la respuesta correcta |
| POST | `/api/simulacros` | Arma un simulacro `{ "tema": "matematicas", "cantidad": 5 }` |
| POST | `/api/calificar` | Califica `{ "respuestas": [{ "id": 1, "opcion": "30" }] }` |

## Secretos de GitHub Actions

| Secreto | Dónde se crea | Uso |
|---|---|---|
| `SONAR_TOKEN` | sonarcloud.io → My Account → Security | Job `sonar` de la CI |
| `SNYK_TOKEN` | app.snyk.io → Account settings → Auth Token | Job `snyk` de la CI |
| `GITHUB_TOKEN` | Automático | Publicar la imagen en GHCR en la CD |

En SonarQube Cloud hay que desactivar Automatic Analysis (Administration → Analysis Method) para que el análisis lo haga la CI.

## Configurar Jenkins

### Credenciales

| ID | Tipo | Uso |
|---|---|---|
| `dockerhub-credentials` | Username with password | Usuario y access token de Docker Hub |
| `snyk-token` | Secret text | Token de API de Snyk |
| `kubeconfig` | Secret file | kubeconfig del clúster destino |

### Parámetros del job

| Parámetro | Tipo | Por defecto | Efecto |
|---|---|---|---|
| `DESPLEGAR` | booleano | `false` | Despliega en Kubernetes después de publicar la imagen |
| `ENTORNO` | opción | `staging` | Namespace destino (`staging` o `produccion`) |
| `MONITOREO` | booleano | `true` | Aplica ServiceMonitor, alertas y dashboard |
| `SNYK_UMBRAL` | opción | `high` | Severidad mínima que detiene el pipeline |

Además se define la variable global `DOCKERHUB_USER` (Manage Jenkins → System → Global properties). Los plugins necesarios son Pipeline, Git, Docker Pipeline, Credentials Binding y Timestamper. El job es tipo Pipeline con "Pipeline script from SCM" apuntando a este repositorio.

Más detalle en [`docs/DOCUMENTACION_TECNICA.md`](docs/DOCUMENTACION_TECNICA.md).
