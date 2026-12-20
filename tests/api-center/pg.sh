#!/bin/sh
# Geçici yerel Postgres: pg.sh start <dizin> <port> | stop <dizin>
# Yalnız 127.0.0.1 dinler; veri dizini verilen boş klasörde oluşur.
set -e
export LC_ALL=C
BIN=$(dirname "$(command -v initdb || ls /opt/homebrew/opt/postgresql@1*/bin/initdb | tail -1)")
case "$1" in
  start)
    "$BIN/initdb" -D "$2" -U postgres -A trust --locale=C -E UTF8 >/dev/null
    "$BIN/pg_ctl" -D "$2" -w -l "$2/server.log" -o "-p $3 -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c fsync=off -c max_connections=200" start ;;
  stop) "$BIN/pg_ctl" -D "$2" -m fast stop ;;
esac
