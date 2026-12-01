FROM rust:1.89-slim AS build
WORKDIR /src
COPY Cargo.toml ./
COPY src ./src
RUN cargo build --release

FROM debian:bookworm-slim
WORKDIR /app
COPY --from=build /src/target/release/work-management-axum ./server
EXPOSE 8081
ENTRYPOINT ["/app/server"]
