#!/usr/bin/env bash
# Sabit sürüm + sabit özet. Özet tutmazsa kurulum durur.
set -euo pipefail
get() { # ad, adres, sha256
  local f; f=$(mktemp)
  curl -fsSL "$2" -o "$f"
  echo "$3  $f" | sha256sum -c - >/dev/null
  sudo tar -xzf "$f" -C /usr/local/bin "$1"
  rm "$f"; echo "$1 kuruldu"
}
for t in "$@"; do
  case $t in
    gitleaks) get gitleaks https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz 551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb ;;
    syft) get syft https://github.com/anchore/syft/releases/download/v1.57.2/syft_1.57.2_linux_amd64.tar.gz ad92bd3ec1b94a3df01d4d0aec199afa9c42b72e86da436ff5f837914d32706b ;;
    *) echo "bilinmeyen araç: $t"; exit 1 ;;
  esac
done
