# Noctua CI/CD Lab

![CI](https://github.com/valeriaguerrerom/noctua-cicd-lab/actions/workflows/ci.yml/badge.svg)

Aplicación web pequeña de simulacros (banco de preguntas por tema, armado de un simulacro y calificación) que sirve como base del laboratorio técnico de la Unidad 2 de Fundamentos DevOps. El código está en GitHub, la integración continua corre en GitHub Actions y la entrega continua está definida en un Jenkinsfile que construye la imagen Docker, la publica en Docker Hub y deja listo el despliegue en Kubernetes.

Autora: Valeria Sofía Guerrero Mejía · Maestría en Inteligencia Artificial · Universidad de La Sabana

## Flujo CI/CD

```
 desarrolladora            GitHub                 GitHub Actions (CI)                 Jenkins (CD)                    Docker Hub         Kubernetes
 ─────────────            ───────                ───────────────────                 ────────────                    ──────────         ──────────
 git push / PR  ───────►  repositorio  ───────►  checkout                            clonar repositorio
                                                 npm ci                              verificar (lint + pruebas)
                                                 ESLint + SonarQube Cloud            construir imagen Docker
                                                 Jest + cobertura (Node 20 y 22)     prueba de humo de la imagen
                                                 npm audit + Trivy (seguridad)       publicar imagen  ───────────►   usuario/noctua-cicd-lab:N-sha
                                                 docker build + Trivy + humo         desplegar (opcional) ───────────────────────────────►  deployment + service
```

1. Cada `push` o `pull request` hacia `main` o `develop` dispara el workflow `.github/workflows/ci.yml`.
2. Si la CI queda en verde y el cambio se integra a `main`, Jenkins ejecuta el `Jenkinsfile`.
3. Jenkins etiqueta la imagen con el número de build y el commit (`N-sha`), así cada versión publicada se puede rastrear hasta su código.
4. El despliegue es opcional (parámetro `DESPLEGAR`) y no depende de un proveedor, porque usa `kubectl` con un kubeconfig guardado como credencial.

## Estructura

| Ruta | Contenido |
|---|---|
| `src/` | API en Express (`app.js`), servidor (`server.js`) y lógica del banco de preguntas |
| `public/` | Interfaz web sencilla |
| `tests/` | Pruebas unitarias y de API con Jest y Supertest |
| `.github/workflows/ci.yml` | Pipeline de CI en GitHub Actions |
| `Jenkinsfile` | Pipeline de CD en Jenkins |
| `Dockerfile` | Imagen de producción en dos etapas, sin usuario root |
| `k8s/` | Deployment y Service para Kubernetes |
| `jenkins/docker-compose.yml` | Jenkins local para pruebas |
| `docs/` | Documentación técnica y capturas |

## Correr en local

```bash
npm ci
npm run lint
npm test
npm start          # http://localhost:3000
```

Con Docker

```bash
docker build -t noctua-cicd-lab .
docker run -p 3000:3000 noctua-cicd-lab
```

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/health` | Estado de la aplicación (lo usan las probes de Kubernetes) |
| GET | `/api/temas` | Temas disponibles |
| GET | `/api/preguntas?tema=` | Preguntas sin la respuesta correcta |
| POST | `/api/simulacros` | Arma un simulacro `{ "tema": "matematicas", "cantidad": 5 }` |
| POST | `/api/calificar` | Califica `{ "respuestas": [{ "id": 1, "opcion": "30" }] }` |

## Configurar Jenkins

1. Instalar los plugins Pipeline, Git, Docker Pipeline y Credentials Binding.
2. Crear la credencial `dockerhub-credentials` (usuario y token de Docker Hub).
3. Crear un job tipo Pipeline con "Pipeline script from SCM" apuntando a este repositorio y al archivo `Jenkinsfile`.
4. En el `Jenkinsfile`, cambiar `TU_USUARIO_DOCKERHUB` por el usuario real de Docker Hub.

## Configurar SonarQube Cloud

1. Entrar a sonarcloud.io con la cuenta de GitHub e importar el repositorio `noctua-cicd-lab`.
2. En Administration → Analysis Method, desactivar Automatic Analysis.
3. Crear un token en My Account → Security y guardarlo en GitHub como secreto `SONAR_TOKEN` (Settings → Secrets and variables → Actions).

Más detalle en [`docs/DOCUMENTACION_TECNICA.md`](docs/DOCUMENTACION_TECNICA.md).
