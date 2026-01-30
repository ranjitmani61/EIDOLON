// EIDOLON Sovereign - Jenkins Pipeline Stages Library
// ===================================================
// Reusable pipeline stages for Jenkins shared library

/**
 * Build and push Docker image
 * @param imageName Name of the image
 * @param dockerfile Path to Dockerfile
 * @param context Build context path
 * @param registry Container registry URL
 * @param version Image version tag
 */
def buildAndPushImage(Map config) {
    def imageName = config.imageName
    def dockerfile = config.dockerfile
    def context = config.context
    def registry = config.registry ?: 'ghcr.io'
    def version = config.version ?: 'latest'
    def additionalTags = config.additionalTags ?: ['latest']

    def fullImageName = "${registry}/${imageName}"
    
    // Build image
    sh """
        docker build \
            --build-arg BUILD_VERSION=${version} \
            --build-arg BUILD_DATE=\$(date -u +"%Y-%m-%dT%H:%M:%SZ") \
            -t ${fullImageName}:${version} \
            -f ${dockerfile} \
            ${context}
    """
    
    // Tag additional tags
    additionalTags.each { tag ->
        sh "docker tag ${fullImageName}:${version} ${fullImageName}:${tag}"
    }
    
    // Push all tags
    sh "docker push ${fullImageName}:${version}"
    additionalTags.each { tag ->
        sh "docker push ${fullImageName}:${tag}"
    }
    
    return fullImageName
}

/**
 * Run security scan on container image
 * @param image Full image name with tag
 * @param severity Minimum severity to report (CRITICAL, HIGH, MEDIUM, LOW)
 * @param failOnVulnerability Whether to fail build on vulnerabilities
 */
def scanContainerImage(Map config) {
    def image = config.image
    def severity = config.severity ?: 'HIGH,CRITICAL'
    def failOnVulnerability = config.failOnVulnerability ?: false
    def exitCode = failOnVulnerability ? 1 : 0
    
    sh """
        trivy image \
            --exit-code ${exitCode} \
            --severity ${severity} \
            --format table \
            ${image}
    """
}

/**
 * Deploy to Kubernetes using Helm
 * @param release Helm release name
 * @param chart Path to Helm chart
 * @param namespace Kubernetes namespace
 * @param values Values file path
 * @param sets Map of additional --set values
 * @param timeout Deployment timeout
 */
def helmDeploy(Map config) {
    def release = config.release ?: 'eidolon'
    def chart = config.chart
    def namespace = config.namespace
    def values = config.values
    def sets = config.sets ?: [:]
    def timeout = config.timeout ?: '10m'
    def wait = config.wait != false
    def atomic = config.atomic ?: false
    
    def setArgs = sets.collect { k, v -> "--set ${k}=${v}" }.join(' ')
    def waitArg = wait ? '--wait' : ''
    def atomicArg = atomic ? '--atomic' : ''
    
    sh """
        helm upgrade --install ${release} ${chart} \
            --namespace ${namespace} \
            --create-namespace \
            --values ${values} \
            ${setArgs} \
            ${waitArg} \
            ${atomicArg} \
            --timeout ${timeout}
    """
}

/**
 * Run database migration
 * @param environment Target environment
 * @param dryRun Whether to run in dry-run mode
 */
def runDatabaseMigration(Map config) {
    def environment = config.environment
    def dryRun = config.dryRun ?: false
    def dryRunFlag = dryRun ? '--dry-run' : ''
    
    sh """
        kubectl exec -n eidolon-${environment} deploy/eidolon-backend -- \
            python manage.py migrate ${dryRunFlag}
    """
}

/**
 * Run smoke tests against deployed environment
 * @param baseUrl Base URL of the deployed application
 * @param timeout Request timeout in seconds
 */
def runSmokeTests(Map config) {
    def baseUrl = config.baseUrl
    def timeout = config.timeout ?: 30
    
    def tests = [
        [name: 'Health Check', endpoint: '/health', expectedStatus: 200],
        [name: 'Status Check', endpoint: '/status', expectedStatus: 200],
        [name: 'API Version', endpoint: '/api/v1/', expectedStatus: 200]
    ]
    
    def failures = []
    
    tests.each { test ->
        def url = "${baseUrl}${test.endpoint}"
        def status = sh(
            script: "curl -s -o /dev/null -w '%{http_code}' --max-time ${timeout} ${url}",
            returnStdout: true
        ).trim()
        
        if (status.toInteger() != test.expectedStatus) {
            failures.add("${test.name}: Expected ${test.expectedStatus}, got ${status}")
        } else {
            echo "✅ ${test.name}: OK (${status})"
        }
    }
    
    if (failures.size() > 0) {
        error "Smoke tests failed:\n${failures.join('\n')}"
    }
    
    echo "All smoke tests passed!"
}

/**
 * Send notification to Slack
 * @param channel Slack channel
 * @param color Message color (good, warning, danger)
 * @param title Message title
 * @param message Message body
 * @param fields Additional fields
 */
def notifySlack(Map config) {
    def channel = config.channel ?: '#deployments'
    def color = config.color ?: 'good'
    def title = config.title
    def message = config.message
    def fields = config.fields ?: []
    
    def attachments = [
        [
            color: color,
            title: title,
            text: message,
            fields: fields,
            footer: "EIDOLON CI/CD",
            ts: System.currentTimeMillis() / 1000
        ]
    ]
    
    slackSend(
        channel: channel,
        attachments: attachments
    )
}

/**
 * Create GitHub release
 * @param version Release version
 * @param notes Release notes
 * @param draft Whether to create as draft
 * @param prerelease Whether this is a pre-release
 */
def createGitHubRelease(Map config) {
    def version = config.version
    def notes = config.notes ?: ''
    def draft = config.draft ?: false
    def prerelease = config.prerelease ?: false
    
    def draftFlag = draft ? '--draft' : ''
    def prereleaseFlag = prerelease ? '--prerelease' : ''
    
    sh """
        gh release create ${version} \
            --title "Release ${version}" \
            --notes "${notes}" \
            ${draftFlag} \
            ${prereleaseFlag}
    """
}

/**
 * Run load test
 * @param script K6 script path
 * @param duration Test duration
 * @param vus Virtual users
 */
def runLoadTest(Map config) {
    def script = config.script
    def duration = config.duration ?: '30s'
    def vus = config.vus ?: 10
    def threshold = config.threshold ?: 'http_req_duration{expected_response:true}<500'
    
    sh """
        k6 run \
            --duration ${duration} \
            --vus ${vus} \
            --threshold '${threshold}' \
            ${script}
    """
}

/**
 * Rollback Helm release
 * @param release Helm release name
 * @param namespace Kubernetes namespace
 * @param revision Revision to rollback to (optional, defaults to previous)
 */
def helmRollback(Map config) {
    def release = config.release ?: 'eidolon'
    def namespace = config.namespace
    def revision = config.revision ?: 0  // 0 means previous revision
    
    if (revision == 0) {
        sh "helm rollback ${release} -n ${namespace}"
    } else {
        sh "helm rollback ${release} ${revision} -n ${namespace}"
    }
    
    // Wait for rollback to complete
    sh """
        kubectl rollout status deployment/${release}-frontend -n ${namespace} --timeout=5m
        kubectl rollout status deployment/${release}-backend -n ${namespace} --timeout=5m
    """
}

/**
 * Update Kubernetes config for AWS EKS
 * @param clusterName EKS cluster name
 * @param region AWS region
 */
def configureEKS(Map config) {
    def clusterName = config.clusterName
    def region = config.region ?: 'us-west-2'
    
    sh "aws eks update-kubeconfig --name ${clusterName} --region ${region}"
}

/**
 * Cleanup old Docker images
 * @param registry Container registry
 * @param imageName Image name
 * @param keepCount Number of images to keep
 */
def cleanupOldImages(Map config) {
    def registry = config.registry
    def imageName = config.imageName
    def keepCount = config.keepCount ?: 10
    
    echo "Cleaning up old images, keeping last ${keepCount}"
    // Implementation depends on registry type
    // This is a placeholder for registry-specific cleanup
}

return this
