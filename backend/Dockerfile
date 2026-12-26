# syntax=docker/dockerfile:1
FROM eclipse-temurin:21-jdk AS build
WORKDIR /build
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN ./mvnw -q dependency:go-offline -DskipTests || true
COPY src src
RUN ./mvnw -q -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system --uid 1001 cardpool
COPY --from=build /build/target/cardpool-backend-*.jar app.jar
USER cardpool
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
