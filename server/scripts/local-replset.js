import { MongoMemoryReplSet } from "mongodb-memory-server";
import fs from "node:fs";
import path from "node:path";

const dbPath = path.resolve(process.cwd(), ".local-mongo");
fs.mkdirSync(dbPath, { recursive: true });

const port = Number(process.env.LOCAL_MONGO_PORT || 27018);

const winMongod = "C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe";
const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || (fs.existsSync(winMongod) ? winMongod : undefined);

const replSet = await MongoMemoryReplSet.create({
  replSet: {
    name: "rs0",
    count: 1,
    storageEngine: "wiredTiger",
  },
  ...(systemBinary ? { binary: { systemBinary } } : {}),
  instanceOpts: [{ port, dbPath }],
});

console.log(`Local MongoDB replica set running at: ${replSet.getUri("yantrika")}`);
console.log("Press Ctrl+C to stop.");

const stop = async () => {
  await replSet.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
