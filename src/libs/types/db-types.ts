import type { db } from "@/drizzle/db";

export type DB = typeof db;
export type TX = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type DBOrTX = DB | TX;
