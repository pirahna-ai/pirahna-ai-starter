FROM golang:1.21-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
COPY *.go ./
RUN go mod download && go build -o /out/server .

FROM alpine:3.19
WORKDIR /app
COPY --from=build /out/server ./server
EXPOSE 8081
ENTRYPOINT ["/app/server"]
