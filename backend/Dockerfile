FROM maven:3.9.11-eclipse-temurin-25 AS build
WORKDIR /workspace

# Route Maven Central via Google's GCS mirror to avoid Maven Central 429 rate-limits on shared CI runners
RUN mkdir -p /root/.m2 && printf '<settings><mirrors><mirror><id>google-maven-central</id><name>GCS Maven Central mirror</name><url>https://maven-central.storage-download.googleapis.com/maven2</url><mirrorOf>central</mirrorOf></mirror></mirrors></settings>\n' > /root/.m2/settings.xml

# Pre-cache dependencies cleanly before copying source
COPY pom.xml .
RUN mvn -B -Dmaven.wagon.http.retryHandler.count=5 dependency:go-offline || true

COPY src ./src
RUN mvn -B -Dmaven.test.skip=true -Dmaven.wagon.http.retryHandler.count=5 clean package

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
