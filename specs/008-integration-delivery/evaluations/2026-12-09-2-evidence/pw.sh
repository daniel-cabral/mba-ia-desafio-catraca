#!/usr/bin/env bash
docker run --rm --network host -v ~/eval-f08-2-tools:/w -w /w mcr.microsoft.com/playwright:v1.65.2-noble node flow.mjs "$1"
