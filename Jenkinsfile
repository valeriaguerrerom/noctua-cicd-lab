// Pipeline de Entrega Continua (CD) para noctua-cicd-lab
// Requisitos en Jenkins:
//   * Plugins: Pipeline, Git, Docker Pipeline, Credentials Binding
//   * Credencial "dockerhub-credentials" (usuario y token de Docker Hub)
//   * Variable DOCKERHUB_USER con el usuario de Docker Hub (o editar abajo)
//   * Opcional: credencial "kubeconfig" (archivo secreto) para el stage de despliegue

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
                        kubectl apply -n ${params.ENTORNO} -f k8s/
                        kubectl set image -n ${params.ENTORNO} deployment/noctua-cicd-lab app=${IMAGEN}:${env.TAG}
                        kubectl rollout status -n ${params.ENTORNO} deployment/noctua-cicd-lab --timeout=120s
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
