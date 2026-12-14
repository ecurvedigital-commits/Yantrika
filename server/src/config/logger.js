import pino from "pino";
import { getEnv } from "./env.js";

const env = getEnv();

export const logger = pino({
  level: env.isTest ? "silent" : env.LOG_LEVEL,
  base: { service: "yantrika-api" },
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      'req.headers["x-csrf-token"]',
      'res.headers["set-cookie"]',
      "*.password",
      "*.passwordHash",
      "*.token",
      "*.refreshToken",
      "*.accessToken",
      "*.qrToken",
    ],
    censor: "[redacted]",
  },
  transport:
    !env.isProduction && !env.isTest
      ? { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:HH:MM:ss" } }
      : undefined,
});
