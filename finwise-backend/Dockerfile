# Etapa 1: compila a API com Maven (não precisa de Java nem Maven instalados na máquina)
FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src src
RUN mvn -q -B package -DskipTests

# Etapa 2: imagem final só com o Java para rodar
FROM eclipse-temurin:25-jre
WORKDIR /app
RUN useradd --system --uid 10001 finwise
COPY --from=build /app/target/finwise-api-*.jar app.jar
USER finwise
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
