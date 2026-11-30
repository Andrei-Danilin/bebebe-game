#!/usr/bin/env bash
# SPEC-053 AC 3: installs Google's OSV-Scanner (the official release binary) into $1 (default: $RUNNER_TEMP/bin, else ./.osv-bin). The version is pinned here and the file is verified against the
# SHA-256 its release publishes (osv-scanner_SHA256SUMS) before it is used; a mismatch stops the job. A new version: change VERSION and SHA256 together.
set -euo pipefail
VERSION="2.7.1"
SHA256="fb7dab19a8bd9bbe5c3189f09d4b7ee1820c9553a23bac202648a56efd2f6ee8"   # osv-scanner_linux_amd64 of v2.7.1
DEST="${1:-${RUNNER_TEMP:-.osv-bin}/bin}"
mkdir -p "$DEST"
curl -fsSL --retry 3 -o "$DEST/osv-scanner" "https://github.com/google/osv-scanner/releases/download/v${VERSION}/osv-scanner_linux_amd64"
echo "${SHA256}  $DEST/osv-scanner" | sha256sum -c - >/dev/null || { echo "osv-scanner: the downloaded file does not match the pinned SHA-256" >&2; rm -f "$DEST/osv-scanner"; exit 1; }
chmod +x "$DEST/osv-scanner"
[ -n "${GITHUB_PATH:-}" ] && echo "$DEST" >> "$GITHUB_PATH"
"$DEST/osv-scanner" --version | head -1
