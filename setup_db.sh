#!/bin/bash
set -e

echo "Starting database setup..."

# 1. Divert logging directories to /tmp to avoid "Operation not permitted" overlayfs errors
if ! dpkg-divert --list | grep -q "/var/log/postgresql"; then
  dpkg-divert --add --rename --divert /tmp/postgresql-log /var/log/postgresql
fi

if ! dpkg-divert --list | grep -q "/var/log/sysstat"; then
  dpkg-divert --add --rename --divert /tmp/sysstat-log /var/log/sysstat
fi

# 2. Update and install postgresql with non-interactive options
echo "Installing PostgreSQL..."
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y -o Dpkg::Options::="--force-confold" -o Dpkg::Options::="--force-confdef" postgresql postgresql-contrib

# 3. Start PostgreSQL service
echo "Starting PostgreSQL service..."
/etc/init.d/postgresql start || pg_ctlcluster 15 main start

# 4. Check if Postgres is active
echo "Checking if pg_isready..."
pg_isready

# 5. Create Database and User
echo "Configuring Sentinel database..."
su - postgres -c "psql -c \"SELECT 1 FROM pg_database WHERE datname = 'sentinel'\"" | grep -q 1 || su - postgres -c "psql -c \"CREATE DATABASE sentinel;\""
su - postgres -c "psql -c \"SELECT 1 FROM pg_roles WHERE rolname = 'sentinel_user'\"" | grep -q 1 || su - postgres -c "psql -c \"CREATE USER sentinel_user WITH PASSWORD 'sentinel_pass' SUPERUSER;\""
su - postgres -c "psql -c \"GRANT ALL PRIVILEGES ON DATABASE sentinel TO sentinel_user;\""

# 6. Apply database schema and seed
echo "Running Prisma db push..."
npx prisma db push

echo "Running Prisma db seed..."
npx prisma db seed

echo "Database setup completed successfully!"
