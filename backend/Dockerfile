FROM maven:3.9.11-eclipse-temurin-25 AS build
WORKDIR /workspace

# Pre-cache dependencies cleanly before copying source
COPY pom.xml .
RUN mvn -B dependency:go-offline

COPY src ./src
RUN mvn -B -Dmaven.test.skip=true clean package

FROM eclipse-temurin:25-jre
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system orion \
    && useradd --system --gid orion --home /app orion

COPY --from=build /workspace/target/*.jar app.jar
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh \
    && chown -R orion:orion /app

USER orion
EXPOSE 10000 7070

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -fsS "http://localhost:${PORT:-7070}/actuator/health" || exit 1

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
