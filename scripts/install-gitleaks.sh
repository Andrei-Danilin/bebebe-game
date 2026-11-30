#!/usr/bin/env bash
# SPEC-053 AC 1 / 5: installs the official gitleaks CLI (the release binary, NOT the gitleaks-action: that one needs a licence for an organisation and is one more
# third-party action) into $1 (default: $RUNNER_TEMP/bin, else ./.gitleaks-bin). The version is pinned here and the tarball is verified against the SHA-256 its release
# publishes (gitleaks_<v>_checksums.txt) before it is unpacked; a mismatch stops the job. A new version: change VERSION and SHA256 together (from the release's checksums file).
set -euo pipefail
VERSION="8.30.1"
SHA256="551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb"   # gitleaks_8.30.1_linux_x64.tar.gz
DEST="${1:-${RUNNER_TEMP:-.gitleaks-bin}/bin}"
mkdir -p "$DEST"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
FILE="gitleaks_${VERSION}_linux_x64.tar.gz"
curl -fsSL --retry 3 -o "$TMP/$FILE" "https://github.com/gitleaks/gitleaks/releases/download/v${VERSION}/${FILE}"
echo "${SHA256}  $TMP/$FILE" | sha256sum -c - >/dev/null || { echo "gitleaks: the downloaded file does not match the pinned SHA-256" >&2; exit 1; }
tar -xzf "$TMP/$FILE" -C "$DEST" gitleaks
chmod +x "$DEST/gitleaks"
[ -n "${GITHUB_PATH:-}" ] && echo "$DEST" >> "$GITHUB_PATH"
"$DEST/gitleaks" version
