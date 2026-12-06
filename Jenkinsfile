// Pipeline de Entrega Continua (CD) para noctua-cicd-lab
//
// ── Plugins requeridos ───────────────────────────────────────────────────────────
//   Pipeline, Git, Docker Pipeline, Credentials Binding, Timestamper
//
// ── Credenciales (Manage Jenkins > Credentials > System > Global) ─────────────────
//   ID                       Tipo                          Uso
//   dockerhub-credentials    Username with password        Usuario y access token de Docker Hub
//                                                          (stage "Publicar en Docker Hub")
//   snyk-token               Secret text                   Token de API de Snyk (stage "Seguridad (Snyk)")
//   kubeconfig               Secret file                   kubeconfig del clúster destino
//                                                          (stage "Desplegar en Kubernetes")
//   Ningún secreto vive en el repositorio: Jenkins los inyecta en tiempo de ejecución
//   con withCredentials y los enmascara en la consola.
//
// ── Variables globales (Manage Jenkins > System > Global properties) ─────────────
//   DOCKERHUB_USER   Usuario de Docker Hub dueño de la imagen. Si no existe se usa el valor
//                    por defecto del bloque environment y el push fallará a propósito.
//
// ── Parámetros de cada ejecución (Build with Parameters) ────────────────────────
//   DESPLEGAR      booleano  false     Si es true, despliega en Kubernetes después de publicar.
//   ENTORNO        opción    staging   Namespace destino (staging o produccion).
//   MONITOREO      booleano  true      Aplica ServiceMonitor, alertas y dashboard de Grafana.
//   SNYK_UMBRAL    opción    high      Severidad mínima que detiene el pipeline en el stage de Snyk.
//
// ── Variables de entorno que define el pipeline ─────────────────────────────────
//   REPO_URL  URL del repositorio · IMAGEN  usuario/noctua-cicd-lab · TAG  <build>-<sha corto>

pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '10'))
        timeout(time: 30, unit: 'MINUTES')
    }

    parameters {
        booleanParam(name: 'DESPLEGAR', defaultValue: false, description: 'Desplegar en Kubernetes después de publicar la imagen')
        choice(name: 'ENTORNO', choices: ['staging', 'produccion'], description: 'Namespace de destino')
        booleanParam(name: 'MONITOREO', defaultValue: true, description: 'Aplicar ServiceMonitor, alertas y dashboard de Grafana')
        choice(name: 'SNYK_UMBRAL', choices: ['high', 'critical', 'medium'], description: 'Severidad mínima que detiene el pipeline')
    }

    environment {
        REPO_URL     = 'https://github.com/valeriaguerrerom/noctua-cicd-lab.git'
        DOCKER_USER  = "${env.DOCKERHUB_USER ?: 'TU_USUARIO_DOCKERHUB'}"
        IMAGEN       = "${DOCKER_USER}/noctua-cicd-lab"
    }

    stages {
        stage('Clonar repositorio') {
            steps {
                // Clona la rama main del repositorio de GitHub
                git branch: 'main', url: "${REPO_URL}"
                script {
                    env.GIT_SHA = sh(script: 'git rev-parse --short HEAD', returnStdout: true).trim()
                    env.TAG = "${env.BUILD_NUMBER}-${env.GIT_SHA}"
                }
                echo "Versión a construir: ${env.TAG}"
            }
        }

        stage('Verificar (pruebas)') {
            // Doble control: CI ya probó el código, pero la imagen solo se construye si las pruebas pasan aquí también
            agent { docker { image 'node:22-alpine'; reuseNode true } }
            steps {
                sh 'npm ci'
                sh 'npm run lint'
                sh 'npm test'
            }
        }

        stage('Seguridad (Snyk)') {
            agent { docker { image 'node:22-alpine'; reuseNode true } }
            steps {
                withCredentials([string(credentialsId: 'snyk-token', variable: 'SNYK_TOKEN')]) {
                    sh 'npm install -g snyk'
                    sh "snyk test --severity-threshold=${params.SNYK_UMBRAL} --json-file-output=snyk-dependencias.json"
                    sh 'snyk iac test k8s/ --json-file-output=snyk-iac.json || true'
                }
            }
            post {
                always { archiveArtifacts artifacts: 'snyk-*.json', allowEmptyArchive: true }
            }
        }

        stage('Construir imagen Docker') {
            steps {
                sh "docker build --build-arg APP_VERSION=${env.TAG} -t ${IMAGEN}:${env.TAG} -t ${IMAGEN}:latest ."
            }
        }

        stage('Prueba de humo de la imagen') {
            steps {
                sh """
                    docker rm -f noctua-smoke || true
                    docker run -d --name noctua-smoke -p 3300:3000 ${IMAGEN}:${env.TAG}
                    sleep 5
                    docker exec noctua-smoke wget -qO- http://localhost:3000/health
                """
            }
            post {
                always { sh 'docker rm -f noctua-smoke || true' }
            }
        }

        stage('Publicar en Docker Hub') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'dockerhub-credentials',
                                                  usernameVariable: 'DH_USER',
                                                  passwordVariable: 'DH_TOKEN')]) {
                    sh 'echo "$DH_TOKEN" | docker login -u "$DH_USER" --password-stdin'
                    sh "docker push ${IMAGEN}:${env.TAG}"
                    sh "docker push ${IMAGEN}:latest"
                }
            }
        }

        stage('Desplegar en Kubernetes') {
            // Entorno agnóstico: funciona con cualquier clúster (EKS, AKS, GKE, minikube) a partir de un kubeconfig
            when { expression { return params.DESPLEGAR } }
            steps {
                withCredentials([file(credentialsId: 'kubeconfig', variable: 'KUBECONFIG')]) {
                    sh """
                        kubectl create namespace ${params.ENTORNO} --dry-run=client -o yaml | kubectl apply -f -
                        sed 's/namespace: noctua/namespace: ${params.ENTORNO}/' k8s/deployment.yaml k8s/service.yaml \
                          | kubectl apply -f -
                        kubectl set image -n ${params.ENTORNO} deployment/noctua-cicd-lab app=${IMAGEN}:${env.TAG}
                        kubectl rollout status -n ${params.ENTORNO} deployment/noctua-cicd-lab --timeout=180s
                    """
                }
            }
            post {
                // Si el rollout falla, se vuelve a la versión anterior (rollback automático).
                failure {
                    withCredentials([file(credentialsId: 'kubeconfig', variable: 'KUBECONFIG')]) {
                        sh "kubectl rollout undo -n ${params.ENTORNO} deployment/noctua-cicd-lab || true"
                    }
                }
            }
        }

        stage('Configurar monitoreo') {
            when { expression { return params.DESPLEGAR && params.MONITOREO } }
            steps {
                withCredentials([file(credentialsId: 'kubeconfig', variable: 'KUBECONFIG')]) {
                    sh """
                        sed 's/namespace: noctua/namespace: ${params.ENTORNO}/' k8s/monitoreo/*.yaml | kubectl apply -f -
                        kubectl -n monitoreo create configmap noctua-dashboard \
                          --from-file=monitoreo/grafana/dashboards/noctua-dashboard.json \
                          --dry-run=client -o yaml | kubectl label -f - --local -o yaml grafana_dashboard=1 | kubectl apply -f -
                    """
                }
            }
        }
    }

    post {
        success { echo "Imagen ${IMAGEN}:${env.TAG} publicada correctamente" }
        failure { echo 'El pipeline falló. Revisar el stage marcado en rojo.' }
        always  { sh 'docker logout || true' }
    }
}
