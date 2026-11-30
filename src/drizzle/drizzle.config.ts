import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({
	path: process.env.NODE_ENV === "production" ? ".env.production" : ".env.development",
});

const url = process.env.DATABASE_MIGRATION_URL || process.env.DATABASE_URL;
if (!url) {
	throw new Error("Missing required env var: DATABASE_URL");
}

export default defineConfig({
	dialect: "postgresql",
	schema: "./src/drizzle/schema/index.ts",
	out: "./src/drizzle/migrations",
	dbCredentials: { url },
	strict: true,
});
