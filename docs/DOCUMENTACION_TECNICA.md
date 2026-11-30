# Documentación técnica · Laboratorio CI/CD

**Fundamentos DevOps · Unidad 2 · Actividad 3, laboratorio técnico**
**Estudiante:** Valeria Sofía Guerrero Mejía
**Repositorio:** https://github.com/valeriaguerrerom/noctua-cicd-lab

## 1. Objetivo

Este laboratorio es el primer entregable del proyecto del curso. Se construyen dos pipelines para una aplicación web cuyo código vive en GitHub y que más adelante se desplegará en un clúster de Kubernetes. El primero, en GitHub Actions, se encarga de la integración continua, es decir, de compilar, probar y validar cada cambio. El segundo, en Jenkins, define la entrega continua, que consiste en clonar el código, construir una imagen Docker, publicarla en Docker Hub y dejar preparado un despliegue que funciona en cualquier clúster.

La aplicación es una versión reducida del generador de simulacros de Noctua IA, el mismo caso que se usó en la arquitectura DevOps de la Actividad 2. Tiene una API en Node.js con Express, una interfaz web mínima y un banco de preguntas en memoria. Se escogió algo pequeño a propósito, para que la atención quede en el flujo de entrega y no en la lógica de negocio.

## 2. Herramientas y por qué se eligieron

| Fase | Herramienta | Justificación |
|---|---|---|
| Control de versiones | Git y GitHub | El código ya vive ahí y GitHub dispara los workflows con cada push o pull request, sin servidores adicionales. |
| Integración continua | GitHub Actions | Está integrado al repositorio, los resultados aparecen en el propio pull request y la configuración queda versionada junto al código en `ci.yml`. Para un equipo pequeño evita mantener un servidor de CI. |
| Análisis estático | ESLint 9 y SonarQube Cloud | ESLint detecta errores comunes y variables sin usar en segundos. SonarQube Cloud revisa calidad, code smells, duplicación, cobertura y secretos expuestos, y deja el historial del proyecto en sonarcloud.io. Es la herramienta que la arquitectura de la Actividad 2 propuso para la fase de calidad. |
| Pruebas | Jest y Supertest | Jest corre pruebas unitarias y mide cobertura. Supertest prueba los endpoints HTTP sin levantar un servidor real. El umbral mínimo de cobertura de líneas es 80 %. |
| Seguridad de dependencias e imágenes | npm audit y Trivy | npm audit falla la CI si aparece una vulnerabilidad alta o crítica en las dependencias de producción. Trivy escanea el repositorio (dependencias, secretos y configuración del Dockerfile y de los manifiestos de Kubernetes) y luego la imagen construida, y bloquea la CI si la imagen trae una vulnerabilidad crítica que ya tenga parche. |
| Empaquetado | Docker | La imagen es el artefacto que viaja entre entornos, siempre igual. Se construye en dos etapas, solo con dependencias de producción y con un usuario sin privilegios. |
| Entrega continua | Jenkins | Permite modelar stages con aprobaciones, parámetros y credenciales guardadas fuera del código. Es lo que pide el laboratorio y deja abierta la puerta a despliegues on premise o en cualquier nube. |
| Registro de imágenes | Docker Hub | Registro público y gratuito, suficiente para el laboratorio. En producción se cambiaría por Amazon ECR, como propone la arquitectura de la Actividad 2. |
| Orquestación | Kubernetes | Los manifiestos de `k8s/` definen dos réplicas, probes de salud sobre `/health` y límites de recursos. Se usarán en la siguiente fase del proyecto. |

Usar GitHub Actions para la CI y Jenkins para la CD tiene sentido aunque parezcan redundantes. La CI necesita velocidad y estar cerca del desarrollador, así que conviene que viva en el mismo GitHub. La CD maneja credenciales de registro y de clúster, y en muchas empresas esas llaves solo existen dentro de un servidor controlado por operaciones. Separar las dos responsabilidades también hace que una falla en el despliegue no bloquee la revisión de código.

## 3. Pipeline de CI en GitHub Actions

Archivo `.github/workflows/ci.yml`. Se ejecuta automáticamente con cada `push` y cada `pull_request` hacia `main` o `develop`, y también se puede lanzar a mano (`workflow_dispatch`). Tiene tres jobs.

**build-test** corre en Node 20 y Node 22 al mismo tiempo (matriz) para comprobar que la aplicación funciona en las dos versiones LTS.

| Paso | Qué hace |
|---|---|
| Checkout del código | `actions/checkout@v4` descarga el commit que disparó el workflow |
| Configurar Node.js | `actions/setup-node@v4` con caché de npm para que las ejecuciones siguientes sean más rápidas |
| Instalar dependencias | `npm ci` instala exactamente lo que dice `package-lock.json` |
| Análisis estático | `npm run lint` con ESLint |
| Pruebas | `npm test` corre 13 pruebas con Jest y falla si la cobertura de líneas baja de 80 % |
| Reporte de cobertura | Sube la carpeta `coverage/` como artefacto descargable |

**sonar** se ejecuta después de build-test. Descarga el historial completo, vuelve a correr las pruebas para generar `coverage/lcov.info` y lanza el escaneo de SonarQube Cloud con la configuración de `sonar-project.properties`. El token se guarda como secreto del repositorio (`SONAR_TOKEN`) y nunca aparece en el código. Si el secreto no existe el job avisa y no rompe el pipeline.

**seguridad** se ejecuta después de build-test. Corre `npm audit --audit-level=high --omit=dev` y después Trivy en modo sistema de archivos con los escáneres de vulnerabilidades, secretos y configuración. El reporte queda como artefacto `trivy-repositorio` para revisarlo después, igual que se hizo en clase con el archivo de reportes de Trivy. La acción de Trivy se fija en la versión v0.36.0, posterior al ataque a la cadena de suministro de marzo de 2026 (CVE-2026-33634), en el que se reescribieron casi todos los tags anteriores de `aquasecurity/trivy-action`. Es un recordatorio de que las propias herramientas del pipeline también son parte de la superficie de ataque.

**docker** también depende de build-test. Construye la imagen sin publicarla, la escanea con Trivy (falla si hay una vulnerabilidad crítica con parche disponible), la arranca y consulta `/health`. Si el contenedor no responde en 15 segundos el job falla. Así se detecta en la CI un Dockerfile roto antes de que llegue a Jenkins.

Además, el workflow usa `concurrency` para cancelar ejecuciones viejas de la misma rama y `permissions: contents: read` para que el token de GitHub tenga el mínimo de permisos.

## 4. Pipeline de CD en Jenkins

Archivo `Jenkinsfile` (pipeline declarativo).

| Stage | Qué hace | Por qué |
|---|---|---|
| Clonar repositorio | `git` sobre la rama `main` y calcula la etiqueta `N-sha` (número de build y commit corto) | Cada imagen queda ligada a un commit exacto, lo que permite rastrear y revertir |
| Verificar (pruebas) | `npm ci`, lint y pruebas dentro de un contenedor `node:22-alpine` | Doble control. No se construye una imagen de un código que no pasa pruebas en el mismo servidor que la va a publicar |
| Construir imagen Docker | `docker build` con dos etiquetas, la versión `N-sha` y `latest` | La etiqueta inmutable sirve para desplegar y la `latest` para pruebas rápidas |
| Prueba de humo de la imagen | Arranca el contenedor y consulta `/health`, y siempre lo elimina al final | Evita publicar una imagen que ni siquiera arranca |
| Publicar en Docker Hub | `docker login` con la credencial `dockerhub-credentials` y `docker push` de las dos etiquetas | El token nunca aparece en el código ni en el log, lo inyecta Credentials Binding |
| Desplegar en Kubernetes | Solo si el parámetro `DESPLEGAR` está activo. Aplica `k8s/`, actualiza la imagen del Deployment y espera el rollout | Es agnóstico al proveedor porque solo necesita un kubeconfig, sirve igual para EKS, AKS, GKE o minikube |

Las opciones del pipeline limitan cada ejecución a 30 minutos, impiden builds simultáneos del mismo job y guardan solo los últimos 10. En `post` se cierra la sesión de Docker siempre, aunque el pipeline falle.

## 5. Relación con la arquitectura de la Actividad 2 y cambios

El laboratorio implementa la parte de CI y define la de CD de la arquitectura propuesta para Noctua IA en la Actividad 2. Se mantienen GitHub como repositorio, GitHub Actions para la integración continua, Jenkins para la entrega continua, SonarQube Cloud para la calidad del código, Trivy y npm audit para la seguridad y Kubernetes como destino del despliegue, con un endpoint de salud que más adelante servirá para el monitoreo.

Hay dos cambios frente al diseño y los dos son deliberados. El primero es el registro de imágenes. La arquitectura usaba Amazon ECR, pero para el laboratorio se usa Docker Hub porque es gratuito, no exige una cuenta de AWS con facturación y sirve igual para demostrar el stage de publicación. Pasar a ECR solo cambia el `docker login` y el nombre de la imagen en el Jenkinsfile. El segundo es el clúster. En vez de EKS, el stage de despliegue se dejó agnóstico con un kubeconfig, para poder probarlo en minikube o kind sin costo y llevarlo a EKS en la siguiente fase sin reescribir el pipeline. Como dijo la profesora en clase, un diseño arquitectónico no está labrado en piedra, y lo importante es que el cambio esté justificado y siga cubriendo las mismas fases.

## 6. Cómo se relaciona con los principios DevOps

El flujo sigue los tres caminos de Kim et al. (2022). El primero, el flujo, aparece en la automatización completa desde el push hasta la imagen publicada, sin pasos manuales que dependan de una persona. El segundo, la retroalimentación, está en que cada pull request muestra en minutos si rompe el lint, las pruebas, la seguridad o el contenedor, y quien hizo el cambio lo ve en el mismo lugar donde trabaja. El tercero, el aprendizaje continuo, se apoya en los artefactos de cobertura y en las etiquetas por commit, que permiten revisar qué versión introdujo un problema. Lwakatare et al. (2016) señalan que la automatización del despliegue es una de las prácticas que más acercan DevOps a la entrega continua, y este laboratorio deja esa automatización lista para la siguiente fase en Kubernetes.

## 7. Evidencias

Las capturas se tomaron de la ejecución #3 del workflow CI (commit `305d226`, segundo intento con el token de SonarQube Cloud configurado) y quedan también en `docs/capturas/`.

![Figura 1. Resumen de la ejecución del workflow CI en GitHub Actions, con los cinco jobs en verde (build y pruebas en Node 20 y 22, SonarQube Cloud, seguridad y validación de la imagen).](capturas/01_actions_resumen.jpg)

![Figura 2. Detalle del job de build y pruebas en Node 22. Se ven el checkout, la instalación con npm ci, ESLint y las pruebas de Jest con su reporte de cobertura.](capturas/02_actions_detalle.jpg)

![Figura 3. Resultado del análisis en SonarQube Cloud desde la CI. La puerta de calidad Sonar way queda aprobada, con 92,6 % de cobertura y 0 % de duplicación.](capturas/03_sonarcloud.jpg)

![Figura 4. Reporte de Trivy en el job de seguridad. No hay vulnerabilidades en las dependencias y aparecen 3 configuraciones a mejorar en el manifiesto de Kubernetes.](capturas/04_trivy.jpg)

![Figura 5. Jenkinsfile en el repositorio con la definición de los stages de construcción, prueba de humo y publicación de la imagen.](capturas/05_jenkinsfile.jpg)

### Hallazgos de los escaneos

Los escaneos no son decorativos, encontraron cosas reales que se dejan registradas para corregir en la siguiente fase.

SonarQube Cloud reportó 1 issue de seguridad de severidad baja en `src/app.js`, porque Express envía por defecto la cabecera `X-Powered-By` y con eso revela la tecnología del servidor. Se corrige con `app.disable("x-powered-by")` o con el middleware Helmet. Aun así la puerta de calidad pasa y la cobertura de pruebas llega a 92,6 %.

Trivy no encontró vulnerabilidades en `package-lock.json` ni problemas en el `Dockerfile`, pero marcó 3 configuraciones de severidad alta en `k8s/deployment.yaml`. Entre ellas están que el contenedor no declara `readOnlyRootFilesystem: true` (KSV‑0014) y que usa el contexto de seguridad por defecto (KSV‑0118). La corrección es agregar un `securityContext` con sistema de archivos de solo lectura, usuario no root y sin escalamiento de privilegios. Como esos manifiestos se aplican en la fase 2, el escaneo de configuración se dejó en modo de reporte (no bloquea) y el de la imagen sí bloquea las vulnerabilidades críticas.

Por último, GitHub avisó que la versión 5 de `sonarqube-scan-action` ya no tiene soporte y recomienda pasar a la v6, un cambio de una línea en `ci.yml` que queda como siguiente mejora.

## 8. Siguientes fases del proyecto

En la segunda fase se desplegará la imagen en un clúster de Kubernetes con los manifiestos de `k8s/` y se ampliarán los conectores de seguridad ya presentes en la CI, por ejemplo usando el resultado de Trivy y la puerta de calidad de SonarQube Cloud para bloquear el despliegue. En la tercera fase se habilitará el monitoreo de la aplicación a partir del endpoint `/health` y de métricas de la API.

## Referencias

Kim, G., Humble, J., Debois, P., Willis, J. y Forsgren, N. (2022). *Manual de DevOps. Transformación exitosa de equipos, herramientas e infraestructura* (T. Demmig, trad.; 2.ª ed.). dpunkt.

Lwakatare, L. E., Kuvaja, P., Oivo, M., Jedlitschka, A., Nguyen Duc, A., Felderer, M., Abrahamsson, P., Amasaki, S. y Mikkonen, T. (2016). Relationship of DevOps to Agile, Lean and Continuous Deployment. A multivocal literature review study. En *Product Focused Software Process Improvement* (pp. 399‑415). Springer.

Turnbull, J. (2014). *The Docker book. Containerization is the new virtualization*. Turnbull Press.
