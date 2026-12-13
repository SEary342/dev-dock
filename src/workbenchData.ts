export const dynamicProviders: Record<string, string[]> = {
  "docker-images": [
    "node:22-alpine",
    "rust:1.86-bookworm",
    "python:3.13-slim",
    "ghcr.io/devdock/ci-runner:latest",
  ],
}
