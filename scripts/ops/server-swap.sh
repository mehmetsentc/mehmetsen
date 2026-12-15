#!/usr/bin/env bash
# Coolify sunucusuna swap ekler / geri alır. Plan: docs/social-studio/SWAP_PLAN.md
#   check     salt okuma (varsayılan)
#   apply     swap dosyasını oluşturur, açar, kalıcı yapar
#   rollback  yalnız bu betiğin eklediğini kaldırır
set -euo pipefail

SWAP_FILE="${SWAP_FILE:-/swapfile-nahaber}"
SIZE_GB="${SIZE_GB:-8}"
MIN_FREE_AFTER_GB="${MIN_FREE_AFTER_GB:-15}"
FSTAB="${FSTAB:-/etc/fstab}"
SYSCTL_FILE="${SYSCTL_FILE:-/etc/sysctl.d/99-nahaber-swap.conf}"
MEMINFO="${MEMINFO:-/proc/meminfo}"
SWAPS="${SWAPS:-/proc/swaps}"
FSTAB_LINE="$SWAP_FILE none swap sw 0 0"

die() { echo "DURDU: $*" >&2; exit 1; }
need_root() { [ "$(id -u)" = 0 ] || die "root gerekli"; }
active() { awk -v f="$SWAP_FILE" '$1==f{found=1} END{exit !found}' "$SWAPS"; }
free_gb() { df -Pk "$(dirname "$SWAP_FILE")" | awk 'NR==2{print int($4/1048576)}'; }
fs_type() { df -PT "$(dirname "$SWAP_FILE")" | awk 'NR==2{print $2}'; }
mem_kb() { awk -v k="$1:" '$1==k{print $2}' "$MEMINFO"; }

check() {
  echo "== Bellek ve swap"; free -h; cat "$SWAPS"
  echo "== Disk ($(fs_type)), boş: $(free_gb) GB"
  echo "== swappiness: $(sysctl -n vm.swappiness)"
  echo "== Derleme kapsayıcısı bellek sınırı (0 = sınır yok)"
  if command -v docker >/dev/null; then
    for c in $(docker ps -q --filter name=buildx_buildkit); do
      docker inspect -f '{{.Name}} Memory={{.HostConfig.Memory}} MemorySwap={{.HostConfig.MemorySwap}}' "$c"
    done
  fi
  echo "== Çekirdek OOM kayıtları (son 5)"
  { dmesg -T 2>/dev/null || true; } | { grep -i 'killed process' || true; } | tail -5
}

apply() {
  need_root
  active && { echo "Zaten açık: $SWAP_FILE"; return 0; }
  [ -e "$SWAP_FILE" ] && die "$SWAP_FILE var ama açık değil; önce elle inceleyin"
  [ "${ALLOW_EXISTING_SWAP:-0}" = 1 ] || [ "$(awk 'NR>1' "$SWAPS" | wc -l)" -eq 0 ] \
    || die "sunucuda başka swap var; yanına eklemek için ALLOW_EXISTING_SWAP=1 (önce onay)"
  case "$(fs_type)" in ext4|xfs) ;; *) die "dosya sistemi $(fs_type); yalnız ext4/xfs destekleniyor" ;; esac
  [ "$(free_gb)" -ge $((SIZE_GB + MIN_FREE_AFTER_GB)) ] || die "boş disk $(free_gb) GB; en az $((SIZE_GB + MIN_FREE_AFTER_GB)) GB gerekli"

  # Yarıda kalırsa dosyayı bırakma.
  trap 'swapoff "$SWAP_FILE" 2>/dev/null || true; rm -f "$SWAP_FILE"; echo "Hata: swap dosyası temizlendi" >&2' ERR
  ( umask 077; nice -n 19 dd if=/dev/zero of="$SWAP_FILE" bs=1M count=$((SIZE_GB * 1024)) status=none )
  chmod 600 "$SWAP_FILE"
  mkswap "$SWAP_FILE" >/dev/null
  swapon "$SWAP_FILE"
  trap - ERR

  cp -p "$FSTAB" "$FSTAB.nahaber-swap.bak"
  grep -qxF "$FSTAB_LINE" "$FSTAB" || printf '\n%s\n' "$FSTAB_LINE" >> "$FSTAB"
  echo "vm.swappiness=10" > "$SYSCTL_FILE"
  sysctl -q -p "$SYSCTL_FILE"
  echo "TAMAM: ${SIZE_GB} GB swap açık"; free -h
}

rollback() {
  need_root
  if active; then
    used=$(awk -v f="$SWAP_FILE" '$1==f{print $4}' "$SWAPS")
    [ "$(mem_kb MemAvailable)" -gt $((used + 524288)) ] || die "swap'taki veri belleğe sığmıyor; derleme yokken tekrar deneyin"
    swapoff "$SWAP_FILE"
  fi
  if grep -qxF "$FSTAB_LINE" "$FSTAB"; then
    tmp=$(mktemp); grep -vxF "$FSTAB_LINE" "$FSTAB" > "$tmp" || true
    cat "$tmp" > "$FSTAB"; rm -f "$tmp"
  fi
  rm -f "$SWAP_FILE" "$SYSCTL_FILE"
  sysctl -q -w vm.swappiness=60
  echo "TAMAM: swap kaldırıldı"; free -h
}

case "${1:-check}" in
  check) check ;; apply) apply ;; rollback) rollback ;;
  *) die "kullanım: $0 check|apply|rollback" ;;
esac
