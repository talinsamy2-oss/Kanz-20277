#!/usr/bin/env bash
set -euo pipefail

# Hardened PostgreSQL setup script for Oracle Cloud Infrastructure (OCI)
# Always Free ARM (Ampere A1) Ubuntu 22.04/24.04 VM.
# Generates strong random credentials on first run; never hardcodes secrets.

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this script with sudo: sudo bash $0" >&2
  exit 1
fi

DB_NAME="${DB_NAME:-kanz_yemen}"
DB_USER="${DB_USER:-kanz_app}"
DB_PASS="${DB_PASS:-$(openssl rand -base64 24 | tr -d '/+=')}"
SSL_DIR="/etc/postgresql/ssl-kanz"
BACKUP_DIR="/var/backups/kanz-postgres"

echo "[1/6] Installing PostgreSQL and OpenSSL tools..."
apt-get update -y
apt-get install -y postgresql postgresql-contrib openssl ufw

PG_VER="$(ls -1 /etc/postgresql | sort -V | tail -n 1)"
PG_CONF="/etc/postgresql/${PG_VER}/main/postgresql.conf"
PG_HBA="/etc/postgresql/${PG_VER}/main/pg_hba.conf"

echo "[2/6] Generating TLS CA and server certificates in ${SSL_DIR}..."
mkdir -p "${SSL_DIR}"
chmod 700 "${SSL_DIR}"

if [[ ! -f "${SSL_DIR}/ca.key" ]]; then
  openssl req -new -x509 -days 3650 -nodes \
    -subj "/CN=Kanz-Oracle-Postgres-CA" \
    -keyout "${SSL_DIR}/ca.key" \
    -out "${SSL_DIR}/ca.crt"
fi

SERVER_CN="${SERVER_CN:-$(hostname -I | awk '{print $1}')}"
if [[ ! -f "${SSL_DIR}/server.key" ]]; then
  SAN_ENTRIES="IP:${SERVER_CN},DNS:localhost"
  if [[ -n "${PUBLIC_IP:-}" && "${PUBLIC_IP}" != "${SERVER_CN}" ]]; then
    SAN_ENTRIES="IP:${PUBLIC_IP},${SAN_ENTRIES}"
  fi
  openssl req -new -nodes \
    -subj "/CN=${PUBLIC_IP:-${SERVER_CN}}" \
    -keyout "${SSL_DIR}/server.key" \
    -out "${SSL_DIR}/server.csr"
  cat > "${SSL_DIR}/server.ext" <<EOF
subjectAltName = ${SAN_ENTRIES}
extendedKeyUsage = serverAuth
EOF
  openssl x509 -req -days 1825 \
    -in "${SSL_DIR}/server.csr" \
    -CA "${SSL_DIR}/ca.crt" -CAkey "${SSL_DIR}/ca.key" -CAcreateserial \
    -out "${SSL_DIR}/server.crt" \
    -extfile "${SSL_DIR}/server.ext"
  rm -f "${SSL_DIR}/server.csr" "${SSL_DIR}/server.ext"
fi

chown -R postgres:postgres "${SSL_DIR}"
chmod 600 "${SSL_DIR}/ca.key" "${SSL_DIR}/server.key"
chmod 644 "${SSL_DIR}/ca.crt" "${SSL_DIR}/server.crt"

echo "[3/6] Creating database '${DB_NAME}' and role '${DB_USER}'..."
sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${DB_USER}') THEN
    CREATE ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASS}';
  END IF;
END
\$\$;
SELECT 'CREATE DATABASE ${DB_NAME} OWNER ${DB_USER}'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = '${DB_NAME}')\gexec
GRANT ALL PRIVILEGES ON DATABASE ${DB_NAME} TO ${DB_USER};
SQL

echo "[4/6] Configuring TLS, listen address, and scram-sha-256 auth..."
sed -i "s/^#\?listen_addresses.*/listen_addresses = '*'/" "${PG_CONF}"
sed -i "s/^#\?ssl =.*/ssl = on/" "${PG_CONF}"
sed -i "s|^#\?ssl_cert_file.*|ssl_cert_file = '${SSL_DIR}/server.crt'|" "${PG_CONF}"
sed -i "s|^#\?ssl_key_file.*|ssl_key_file = '${SSL_DIR}/server.key'|" "${PG_CONF}"
sed -i "s|^#\?ssl_ca_file.*|ssl_ca_file = '${SSL_DIR}/ca.crt'|" "${PG_CONF}"
sed -i "s/^#\?password_encryption.*/password_encryption = scram-sha-256/" "${PG_CONF}"

if ! grep -q "Kanz-Oracle-SSL" "${PG_HBA}"; then
  cat >> "${PG_HBA}" <<EOF

# Kanz-Oracle-SSL: Allow TLS-encrypted app connections only
hostssl ${DB_NAME} ${DB_USER} 0.0.0.0/0 scram-sha-256
hostssl ${DB_NAME} ${DB_USER} ::/0 scram-sha-256
EOF
fi

systemctl restart postgresql
systemctl enable postgresql

echo "[5/6] Scheduling daily compressed backups in ${BACKUP_DIR}..."
mkdir -p "${BACKUP_DIR}"
chown postgres:postgres "${BACKUP_DIR}"
cat > /etc/cron.d/kanz-postgres-backup <<CRON
0 3 * * * postgres pg_dump -Fc ${DB_NAME} > ${BACKUP_DIR}/${DB_NAME}_\$(date +\%Y\%m\%d).dump && find ${BACKUP_DIR} -name "*.dump" -mtime +14 -delete
CRON
chmod 644 /etc/cron.d/kanz-postgres-backup

echo "[6/6] Firewall reminder & connection summary"
echo "=========================================================="
echo "PostgreSQL on Oracle Cloud is ready."
echo "Database : ${DB_NAME}"
echo "User     : ${DB_USER}"
echo "Password : ${DB_PASS}"
echo "Port     : 5432"
echo "SSL Mode : verify-ca (recommended with ca.crt below) or require"
echo "=========================================================="
echo "CA Certificate (paste into App -> قاعدة البيانات والنسخ):"
cat "${SSL_DIR}/ca.crt"
echo "=========================================================="
echo "OCI Ubuntu firewall note (open port 5432 on the VM too):"
echo "  sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 5432 -j ACCEPT"
echo "  sudo netfilter-persistent save"
echo "And restrict OCI VCN Security List port 5432 to your app server IP only."
