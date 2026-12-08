#!/bin/sh
set -eu

if [ -n "${DB_HOST:-}" ]; then
    : "${DB_PORT:?DB_PORT is required when DB_HOST is set}"
    : "${DB_NAME:?DB_NAME is required when DB_HOST is set}"
    export SPRING_DATASOURCE_URL="jdbc:postgresql://${DB_HOST}:${DB_PORT}/${DB_NAME}"
    export SPRING_DATASOURCE_DRIVER_CLASS_NAME=org.postgresql.Driver
    export SPRING_JPA_PROPERTIES_HIBERNATE_DIALECT=org.hibernate.dialect.PostgreSQLDialect
fi

if [ "${SPRING_PROFILES_ACTIVE:-}" = "prod" ]; then
    : "${JWT_SECRET:?JWT_SECRET must be set in prod profile}"
    : "${SPRING_DATASOURCE_USERNAME:?SPRING_DATASOURCE_USERNAME must be set in prod profile}"
    : "${SPRING_DATASOURCE_PASSWORD:?SPRING_DATASOURCE_PASSWORD must be set in prod profile}"
fi

exec java -XX:MaxRAMPercentage=75.0 -XX:+UseG1GC -Djava.security.egd=file:/dev/./urandom -jar /app/app.jar
