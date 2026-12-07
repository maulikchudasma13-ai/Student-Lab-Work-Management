import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);

export const backendEnvPath = path.resolve(currentDir, "..", ".env");

const result = dotenv.config({ path: backendEnvPath });

export const envLoadStatus = {
  path: backendEnvPath,
  loaded: !result.error,
  error: result.error ? result.error.message : null,
};
