#!/bin/sh
set -eu

if [ -n "${DB_HOST:-}" ]; then
    : "${DB_PORT:?DB_PORT is required when DB_HOST is set}"
    : "${DB_NAME:?DB_NAME is required when DB_HOST is set}"
    export SPRING_DATASOURCE_URL="jdbc:postgresql://${DB_HOST}:${DB_PORT}/${DB_NAME}"
    export SPRING_DATASOURCE_DRIVER_CLASS_NAME=org.postgresql.Driver
    export SPRING_JPA_PROPERTIES_HIBERNATE_DIALECT=org.hibernate.dialect.PostgreSQLDialect
fi

exec java -jar /app/app.jar
