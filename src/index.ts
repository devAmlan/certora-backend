import "dotenv/config";
import { showRoutes } from "hono/dev";
import { app } from "./app";

const isProduction = process.env.NODE_ENV === "production";

export const port = Number(process.env.PORT ?? (isProduction ? 3000 : 1338));

if (!isProduction) {
	showRoutes(app);
}

export const fetch = app.fetch;
export default { port, fetch };
