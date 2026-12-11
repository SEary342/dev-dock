export type DockerContainerStatus = "running" | "stopped" | "restarting" | "unhealthy" | "paused"

export type DockerContainer = {
  id: string
  name: string
  image: string
  status: DockerContainerStatus
  statusText: string
  ports: string[]
  composeProject?: string
  createdAt: string
  startedAt?: string
  command: string
  cpu: string
  memory: string
  networkIo: string
  blockIo: string
}

export type DockerImage = {
  id: string
  repository: string
  tag: string
  imageId: string
  size: string
  createdAt: string
  containers: number
}

export const dockerDaemon = {
  available: true,
  version: "27.5.1",
  context: "desktop-linux",
  socket: "unix:///var/run/docker.sock",
}

export const initialDockerContainers: DockerContainer[] = [
  {
    id: "c1a8e7d2f430",
    name: "storefront-web-1",
    image: "ghcr.io/acme/storefront:1.8.2",
    status: "running",
    statusText: "Up 3 hours",
    ports: ["3000:3000"],
    composeProject: "storefront",
    createdAt: "2026-12-10T17:58:00-05:00",
    startedAt: "2026-12-10T18:10:00-05:00",
    command: "node server.js",
    cpu: "2.4%",
    memory: "186 MiB / 2 GiB",
    networkIo: "18.2 MB / 4.7 MB",
    blockIo: "12.4 MB / 0 B",
  },
  {
    id: "9f6b2a1c8d03",
    name: "storefront-api-1",
    image: "ghcr.io/acme/storefront-api:1.8.2",
    status: "running",
    statusText: "Up 3 hours",
    ports: ["8080:8080"],
    composeProject: "storefront",
    createdAt: "2026-12-10T17:57:00-05:00",
    startedAt: "2026-12-10T18:10:00-05:00",
    command: "./api --config /etc/storefront/config.yml",
    cpu: "4.1%",
    memory: "342 MiB / 2 GiB",
    networkIo: "26.8 MB / 31.3 MB",
    blockIo: "48.1 MB / 2.0 MB",
  },
  {
    id: "4e2d7a9c1b65",
    name: "storefront-db-1",
    image: "postgres:16.4-alpine",
    status: "running",
    statusText: "Up 3 hours (healthy)",
    ports: ["5432:5432"],
    composeProject: "storefront",
    createdAt: "2026-12-10T17:55:00-05:00",
    startedAt: "2026-12-10T18:10:00-05:00",
    command: "docker-entrypoint.sh postgres",
    cpu: "0.8%",
    memory: "224 MiB / 2 GiB",
    networkIo: "2.3 MB / 5.1 MB",
    blockIo: "118 MB / 64.2 MB",
  },
  {
    id: "07bd83a5c1ef",
    name: "storefront-cache-1",
    image: "redis:7.4-alpine",
    status: "stopped",
    statusText: "Exited (0) 26 minutes ago",
    ports: ["6379:6379"],
    composeProject: "storefront",
    createdAt: "2026-12-10T17:55:00-05:00",
    command: "docker-entrypoint.sh redis-server",
    cpu: "—",
    memory: "—",
    networkIo: "—",
    blockIo: "—",
  },
  {
    id: "6c3f129e0ab4",
    name: "metrics-prometheus-1",
    image: "prom/prometheus:v2.55.1",
    status: "unhealthy",
    statusText: "Up 18 hours (unhealthy)",
    ports: ["9090:9090"],
    composeProject: "observability",
    createdAt: "2026-12-09T03:12:00-05:00",
    startedAt: "2026-12-09T03:12:00-05:00",
    command: "/bin/prometheus --config.file=/etc/prometheus/prometheus.yml",
    cpu: "1.2%",
    memory: "391 MiB / 1 GiB",
    networkIo: "5.4 MB / 1.8 MB",
    blockIo: "23.1 MB / 0 B",
  },
  {
    id: "ab82e04f7d19",
    name: "thumbnail-worker",
    image: "ghcr.io/acme/thumbnail-worker:latest",
    status: "restarting",
    statusText: "Restarting (137) 12 seconds ago",
    ports: [],
    createdAt: "2026-12-10T14:43:00-05:00",
    command: "python -m worker",
    cpu: "0.0%",
    memory: "—",
    networkIo: "—",
    blockIo: "—",
  },
]

export const initialDockerImages: DockerImage[] = [
  {
    id: "img-storefront",
    repository: "ghcr.io/acme/storefront",
    tag: "1.8.2",
    imageId: "sha256:92a4d17c6ef0",
    size: "184 MB",
    createdAt: "2026-12-08",
    containers: 1,
  },
  {
    id: "img-api",
    repository: "ghcr.io/acme/storefront-api",
    tag: "1.8.2",
    imageId: "sha256:48bc2e9831ad",
    size: "236 MB",
    createdAt: "2026-12-08",
    containers: 1,
  },
  {
    id: "img-postgres",
    repository: "postgres",
    tag: "16.4-alpine",
    imageId: "sha256:1082cd3a702e",
    size: "242 MB",
    createdAt: "2026-11-21",
    containers: 1,
  },
  {
    id: "img-redis",
    repository: "redis",
    tag: "7.4-alpine",
    imageId: "sha256:fa3b201dad87",
    size: "41.2 MB",
    createdAt: "2026-11-14",
    containers: 1,
  },
  {
    id: "img-prometheus",
    repository: "prom/prometheus",
    tag: "v2.55.1",
    imageId: "sha256:2e2f91dbe931",
    size: "288 MB",
    createdAt: "2026-10-30",
    containers: 1,
  },
  {
    id: "img-worker",
    repository: "ghcr.io/acme/thumbnail-worker",
    tag: "latest",
    imageId: "sha256:bd0a8c540ef1",
    size: "312 MB",
    createdAt: "2026-12-10",
    containers: 1,
  },
  {
    id: "img-node",
    repository: "node",
    tag: "22-alpine",
    imageId: "sha256:5d7a24f89c11",
    size: "128 MB",
    createdAt: "2026-12-02",
    containers: 0,
  },
]

export const initialDockerLogs: Record<string, string[]> = {
  c1a8e7d2f430: [
    "2026-12-10T21:07:14.022Z  INFO  http: GET /health 200 2ms",
    "2026-12-10T21:07:15.183Z  INFO  http: GET /products?limit=24 200 18ms",
    "2026-12-10T21:07:18.006Z  INFO  cache: hit key=products:featured",
    "2026-12-10T21:07:21.401Z  INFO  http: GET /assets/app.css 304 1ms",
    "2026-12-10T21:07:28.914Z  INFO  http: GET /health 200 1ms",
    "2026-12-10T21:08:02.113Z  INFO  http: GET /products/sku-4821 200 12ms",
    "2026-12-10T21:08:02.119Z  INFO  cache: miss key=product:sku-4821",
    "2026-12-10T21:08:10.571Z  INFO  http: GET /health 200 2ms",
    "2026-12-10T21:08:46.992Z  INFO  http: GET /health 200 2ms",
    "2026-12-10T21:09:14.127Z  INFO  http: GET /checkout/session 201 43ms",
    "2026-12-10T21:09:14.131Z  INFO  cache: set key=cart:session-87f2 ttl=900",
    "2026-12-10T21:10:06.044Z  INFO  http: GET /health 200 2ms",
  ],
  "9f6b2a1c8d03": [
    "2026-12-10T21:08:11.072Z  INFO  server: listening on 0.0.0.0:8080",
    "2026-12-10T21:08:12.419Z  INFO  db: connection pool ready max=12",
    "2026-12-10T21:08:18.204Z  INFO  request: GET /health status=200 duration=3ms",
    "2026-12-10T21:08:29.518Z  INFO  request: GET /v1/catalog status=200 duration=26ms",
    "2026-12-10T21:09:03.200Z  WARN  cache: redis unavailable; using database fallback",
    "2026-12-10T21:09:03.219Z  INFO  request: GET /v1/catalog status=200 duration=91ms",
    "2026-12-10T21:09:42.018Z  INFO  request: POST /v1/checkout status=201 duration=43ms",
  ],
  "4e2d7a9c1b65": [
    "2026-12-10T21:06:44.914Z  LOG:  database system is ready to accept connections",
    "2026-12-10T21:07:03.827Z  LOG:  checkpoint starting: time",
    "2026-12-10T21:07:06.318Z  LOG:  checkpoint complete: wrote 14 buffers",
    "2026-12-10T21:08:17.180Z  LOG:  connection authorized: user=storefront database=app",
    "2026-12-10T21:09:38.404Z  LOG:  connection authorized: user=storefront database=app",
  ],
  "07bd83a5c1ef": [
    "2026-12-10T20:42:18.312Z  1:M 10 Dec 2026 20:42:18.312 * Ready to accept connections",
    "2026-12-10T20:42:18.316Z  1:M 10 Dec 2026 20:42:18.316 * DB loaded from disk",
    "2026-12-10T20:44:02.804Z  1:M 10 Dec 2026 20:44:02.804 * 5 changes in 60 seconds. Saving...",
  ],
  "6c3f129e0ab4": [
    '2026-12-10T21:04:16.112Z  level=info  ts=2026-12-11T02:04:16Z caller=main.go:562 msg="Starting Prometheus"',
    '2026-12-10T21:04:18.046Z  level=info  ts=2026-12-11T02:04:18Z caller=web.go:576 component=web msg="Start listening" address=0.0.0.0:9090',
    '2026-12-10T21:05:01.324Z  level=warn  ts=2026-12-11T02:05:01Z caller=scrape.go:1432 component="scrape manager" scrape_pool=api target=http://storefront-api:8080/metrics msg="server returned HTTP status 503 Service Unavailable"',
    '2026-12-10T21:05:31.331Z  level=warn  ts=2026-12-11T02:05:31Z caller=scrape.go:1432 component="scrape manager" scrape_pool=api target=http://storefront-api:8080/metrics msg="server returned HTTP status 503 Service Unavailable"',
    '2026-12-10T21:06:01.337Z  level=warn  ts=2026-12-11T02:06:01Z caller=scrape.go:1432 component="scrape manager" scrape_pool=api target=http://storefront-api:8080/metrics msg="server returned HTTP status 503 Service Unavailable"',
  ],
  ab82e04f7d19: [
    "2026-12-10T21:08:30.004Z  INFO  worker: starting queue consumer",
    "2026-12-10T21:08:31.189Z  INFO  worker: connected to amqp://queue:5672",
    "2026-12-10T21:08:43.231Z  ERROR worker: image process exceeded memory limit",
    "2026-12-10T21:08:43.233Z  INFO  worker: shutdown signal received",
    "2026-12-10T21:08:55.744Z  INFO  worker: starting queue consumer",
    "2026-12-10T21:08:56.028Z  ERROR worker: missing required S3_BUCKET environment variable",
  ],
}
