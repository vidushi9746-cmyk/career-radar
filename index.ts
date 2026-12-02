import "dotenv/config";
import express from "express";
import { createApp } from "./server/app";

const app: express.Express = createApp();

export default app;
