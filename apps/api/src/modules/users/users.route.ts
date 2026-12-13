import express from "express"
import { fetchUser } from "./users.controller.js";

const router = express.Router();

router.get('/me', fetchUser);

export { router as userRouter }