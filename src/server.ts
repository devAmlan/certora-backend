import { readFileSync } from "node:fs";
import { createServer } from "node:https";
import { join } from "node:path";
import { createAdaptorServer } from "@hono/node-server";
import { fetch, port } from "./index";

const HOST = process.env.HOST ?? "0.0.0.0";
const useSsl = process.env.USE_SSL?.toLowerCase() === "true";

function sslOptions() {
	const certPath = process.env.SSL_CERT_PATH ?? "cert";
	return {
		key: readFileSync(join(certPath, process.env.SSL_KEY_FILE ?? "key.pem")),
		cert: readFileSync(join(certPath, process.env.SSL_CERT_FILE ?? "cert.pem")),
	};
}

const server = useSsl
	? createAdaptorServer({ fetch, createServer, serverOptions: sslOptions() })
	: createAdaptorServer({ fetch });

server.listen(port, HOST, () => {
	console.log(`✅ Server listening on ${useSsl ? "https" : "http"}://${HOST}:${port}`);
});
