#!/usr/bin/env bash
docker run --rm --network host -e TZ=America/Sao_Paulo \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v /mnt/wsl/docker-desktop/cli-tools/usr/bin/docker:/usr/bin/docker:ro \
  -v /usr/local/lib/docker/cli-plugins/docker-compose:/usr/local/lib/docker/cli-plugins/docker-compose:ro \
  -v ~/eval-f08-tools:/work -v ~/eval-catraca-f08:/clone:ro -w /work mcr.microsoft.com/playwright:v1.65.2-noble "$@"
